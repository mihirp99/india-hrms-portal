import "server-only";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import type { Role } from "@/lib/rbac/roles";
import { ApprovalError, cancel as cancelApproval, createApproval } from "@/modules/approvals/service";
import { resolveApprovers } from "@/modules/approvals/resolver";
import { notify } from "@/modules/notifications/service";
import { getOffDays, getWeeklyOffs } from "./calendar";
import { EXAMPLE_LEAVE_TYPES } from "./examples";
import { balanceOf, carryForwardYear, ensureYearlyGrant, lockEmployee, parseDaysByYear, reverseRequest, type GrantEmployee } from "./ledger";
import { getEmployeeByUser, NO_EMPLOYEE_MESSAGE, type LinkedEmployee } from "./queries";
import {
  canManageLeave,
  checkAdjustment,
  checkCancel,
  dbDateToIso,
  evaluateLeaveRequest,
  formatDateRange,
  formatDays,
  isoToDbDate,
  istToday,
  round1,
  yearOf,
  type Evaluation,
} from "./rules";
import { adjustSchema, applySchema, cancelSchema, yearSchema } from "./schema";

/**
 * Leave management service (server only). Screens call it through actions.ts; the integration test calls it directly.
 * Every function re-checks everything it needs from the database: what the browser sends is never trusted.
 */

export type LeaveResult = { ok: true; message: string; id?: string; counts?: Record<string, number> } | { ok: false; error: string; errors?: string[] };

export interface Actor {
  id: string;
  name: string;
  role: Role;
}

class InvalidRequest extends Error {
  constructor(readonly errors: string[]) {
    super(errors[0]);
  }
}

const fail = (error: string, errors?: string[]): LeaveResult => ({ ok: false, error, ...(errors ? { errors } : {}) });
const firstIssue = (issues: Array<{ message: string }>) => issues[0]?.message ?? "Check the details and try again.";

export function toGrantEmployee(e: LinkedEmployee): GrantEmployee {
  return { id: e.id, dateOfJoining: isoToDbDate(e.dateOfJoining), dateOfLeaving: e.dateOfLeaving ? isoToDbDate(e.dateOfLeaving) : null, gender: e.gender, status: e.status };
}

/** Lazily gives one employee their yearly quota for these years (safe to call on every page view: it is idempotent). */
export async function ensureGrantsFor(employee: LinkedEmployee, years: number[]): Promise<void> {
  const today = istToday();
  for (const year of years) await ensureYearlyGrant(db, toGrantEmployee(employee), year, today, null);
}

function yearsBetween(start: string, end: string): number[] {
  const out: number[] = [];
  for (let y = yearOf(start); y <= yearOf(end) && out.length < 4; y++) out.push(y);
  return out;
}

// ------------------------------------------------------------------ apply

export async function applyForLeave(user: Actor, raw: unknown): Promise<LeaveResult> {
  const parsed = applySchema.safeParse(raw);
  if (!parsed.success) return fail(firstIssue(parsed.error.issues));
  const input = parsed.data;

  const employee = await getEmployeeByUser(user.id);
  if (!employee) return fail(NO_EMPLOYEE_MESSAGE);
  const type = await db.leaveType.findUnique({ where: { id: input.leaveTypeId } });
  if (!type) return fail("This leave type no longer exists. Please choose another.");

  const today = istToday();
  const years = input.endDate >= input.startDate ? yearsBetween(input.startDate, input.endDate) : [];
  const grantEmployee = toGrantEmployee(employee);
  for (const year of years) await ensureYearlyGrant(db, grantEmployee, year, today, user.id);
  const holidays = input.endDate >= input.startDate && years.length <= 3 ? await getOffDays(input.startDate, input.endDate) : new Set<string>();

  let created: { leave: { id: string }; done: Evaluation };
  try {
    created = await db.$transaction(async (tx) => {
      await lockEmployee(tx, employee.id);
      const [existingRows, pendingRows] = await Promise.all([
        tx.leaveRequest.findMany({
          where: { employeeId: employee.id, status: { in: ["PENDING", "APPROVED"] }, startDate: { lte: isoToDbDate(input.endDate) }, endDate: { gte: isoToDbDate(input.startDate) } },
          select: { startDate: true, endDate: true, startHalf: true, endHalf: true },
        }),
        tx.leaveRequest.findMany({ where: { employeeId: employee.id, leaveTypeId: type.id, status: "PENDING" }, select: { daysByYear: true } }),
      ]);
      const balances: Record<string, { balance: number; pending: number }> = {};
      for (const year of years) {
        const pending = pendingRows.reduce((sum, r) => sum + (parseDaysByYear(r.daysByYear).find((p) => p.year === year)?.days ?? 0), 0);
        balances[String(year)] = { balance: await balanceOf(tx, employee.id, type.id, year), pending: round1(pending) };
      }
      const evaluation = evaluateLeaveRequest({
        today,
        employee: { dateOfJoining: employee.dateOfJoining, gender: employee.gender, status: employee.status },
        type: {
          name: type.name,
          annualQuota: Number(type.annualQuota),
          allowHalfDay: type.allowHalfDay,
          allowNegativeBalance: type.allowNegativeBalance,
          maxConsecutiveDays: type.maxConsecutiveDays,
          minNoticeDays: type.minNoticeDays,
          requiresReasonAlways: type.requiresReasonAlways,
          attachmentRequiredAfterDays: type.attachmentRequiredAfterDays,
          countWeekendsAndHolidays: type.countWeekendsAndHolidays,
          applicableGender: type.applicableGender,
          isActive: type.isActive,
        },
        startDate: input.startDate,
        endDate: input.endDate,
        startHalf: input.startHalf,
        endHalf: input.endHalf,
        reason: input.reason,
        holidays,
        existing: existingRows.map((r) => ({ startDate: dbDateToIso(r.startDate), endDate: dbDateToIso(r.endDate), startHalf: r.startHalf, endHalf: r.endHalf })),
        balances,
        weeklyOffs: getWeeklyOffs(),
      });
      if (!evaluation.ok) throw new InvalidRequest(evaluation.errors);
      const leave = await tx.leaveRequest.create({
        data: {
          employeeId: employee.id,
          leaveTypeId: type.id,
          startDate: isoToDbDate(input.startDate),
          endDate: isoToDbDate(input.endDate),
          startHalf: evaluation.startHalf,
          endHalf: evaluation.endHalf,
          days: evaluation.days,
          daysByYear: evaluation.byYear,
          reason: input.reason || null,
        },
        select: { id: true },
      });
      return { leave, done: evaluation };
    });
  } catch (error) {
    if (error instanceof InvalidRequest) return fail(error.errors.join(" "), error.errors);
    throw error;
  }
  const { leave, done } = created;
  const range = formatDateRange(input.startDate, input.endDate);
  try {
    const steps = await resolveApprovers("leave", user.id);
    const { id: approvalId } = await createApproval({
      typeKey: "leave",
      subjectType: "leave_request",
      subjectId: leave.id,
      requesterId: user.id,
      title: `${type.name}, ${range} (${formatDays(done.days)})`,
      summary: `${employee.name} asks for ${formatDays(done.days)} of ${type.name} from ${range}.`,
      payload: { leaveType: type.name, from: input.startDate, to: input.endDate, days: done.days, startHalf: done.startHalf, endHalf: done.endHalf, ...(input.reason ? { reason: input.reason } : {}) },
      steps,
    });
    await db.leaveRequest.update({ where: { id: leave.id }, data: { approvalRequestId: approvalId } });
  } catch (error) {
    await db.leaveRequest.deleteMany({ where: { id: leave.id, approvalRequestId: null } });
    if (error instanceof ApprovalError) return fail(`Your leave could not be sent for approval: ${error.message} Please ask HR for help.`);
    throw error;
  }

  await logAudit({ userId: user.id, action: "leave.applied", entity: "leave_request", entityId: leave.id, detail: { leaveTypeId: type.id, days: done.days, from: input.startDate, to: input.endDate } });
  return { ok: true, id: leave.id, message: `Leave request sent: ${formatDays(done.days)} of ${type.name}. Your approvers have been notified.` };
}

// ------------------------------------------------------------------ cancel

export async function cancelLeave(user: Actor, raw: unknown): Promise<LeaveResult> {
  const parsed = cancelSchema.safeParse(raw);
  if (!parsed.success) return fail(firstIssue(parsed.error.issues));
  const { requestId, reason } = parsed.data;

  const leave = await db.leaveRequest.findUnique({
    where: { id: requestId },
    include: { employee: { select: { userId: true, firstName: true, lastName: true } }, leaveType: { select: { name: true } } },
  });
  const actorIsOwner = leave?.employee.userId === user.id;
  // Somebody who may not touch this request is told it does not exist, the same answer as for an unknown id.
  if (!leave || (!actorIsOwner && !canManageLeave(user.role))) return fail("This leave request could not be found.");

  const today = istToday();
  const check = checkCancel({ status: leave.status, startDate: dbDateToIso(leave.startDate), today, actorIsOwner, actorRole: user.role, reason });
  if (!check.ok) return fail(check.error);

  const range = formatDateRange(dbDateToIso(leave.startDate), dbDateToIso(leave.endDate));
  const link = `/modules/leave/${leave.id}`;

  if (check.needsApprovalCancel) {
    if (leave.approvalRequestId) {
      const result = await cancelApproval({ requestId: leave.approvalRequestId, actorId: user.id, allowRoles: ["HR"] });
      if (!result.ok) return fail(result.error);
    } else {
      const updated = await db.leaveRequest.updateMany({ where: { id: leave.id, status: "PENDING" }, data: { status: "CANCELLED", cancelledAt: new Date() } });
      if (updated.count !== 1) return fail("This request was just decided and can no longer be cancelled.");
    }
    await db.leaveRequest.updateMany({ where: { id: leave.id, status: "CANCELLED" }, data: { cancelReason: reason || null } });
    await logAudit({ userId: user.id, action: "leave.cancelled", entity: "leave_request", entityId: leave.id, detail: { wasApproved: false, byOwner: actorIsOwner } });
    return { ok: true, id: leave.id, message: "Leave request cancelled." };
  }

  try {
    await db.$transaction(async (tx) => {
      await lockEmployee(tx, leave.employeeId);
      const updated = await tx.leaveRequest.updateMany({ where: { id: leave.id, status: "APPROVED" }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason || null } });
      if (updated.count !== 1) throw new InvalidRequest(["This leave was just changed by someone else. Please refresh the page."]);
      await reverseRequest(tx, leave.id, user.id, actorIsOwner ? "Leave cancelled by the employee" : "Leave cancelled by HR or an Admin");
    });
  } catch (error) {
    if (error instanceof InvalidRequest) return fail(error.errors[0]);
    throw error;
  }

  await logAudit({ userId: user.id, action: "leave.cancelled", entity: "leave_request", entityId: leave.id, detail: { wasApproved: true, byOwner: actorIsOwner, days: Number(leave.days) } });
  const fullName = `${leave.employee.firstName} ${leave.employee.lastName}`.trim();
  if (!actorIsOwner && leave.employee.userId) {
    await notify({
      userId: leave.employee.userId,
      type: "leave.cancelled",
      title: `Your ${leave.leaveType.name} was cancelled`,
      body: `${user.name} cancelled your approved ${leave.leaveType.name} for ${range}. The ${formatDays(Number(leave.days))} were returned to your balance.\n\nReason: ${reason}`,
      linkPath: link,
      email: true,
    });
  }
  if (actorIsOwner && leave.approvalRequestId) {
    const deciders = await db.approvalStep.findMany({ where: { requestId: leave.approvalRequestId, decidedById: { not: null } }, select: { decidedById: true } });
    const userIds = [...new Set(deciders.map((d) => d.decidedById).filter((id): id is string => !!id && id !== user.id))];
    if (userIds.length > 0) {
      await notify({ userIds, type: "leave.cancelled", title: `${fullName} cancelled approved leave`, body: `${fullName} cancelled their approved ${leave.leaveType.name} for ${range}. Nothing is needed from you.`, linkPath: link });
    }
  }
  return { ok: true, id: leave.id, message: `Leave cancelled. ${formatDays(Number(leave.days))} returned to the balance.` };
}

// ------------------------------------------------------------------ Admin / HR jobs

function requireManager(actor: Actor): LeaveResult | null {
  return canManageLeave(actor.role) ? null : fail("Only HR or an Admin can do this.");
}

/** Gives every employee who has not left their yearly quota for `year`. Idempotent: running it twice changes nothing. */
export async function runYearlyGrant(actor: Actor, rawYear: unknown): Promise<LeaveResult> {
  const denied = requireManager(actor);
  if (denied) return denied;
  const year = yearSchema.safeParse(rawYear);
  if (!year.success) return fail(firstIssue(year.error.issues));
  const today = istToday();
  if (year.data > yearOf(today) + 1) return fail(`Yearly grants can only be run up to ${yearOf(today) + 1}.`);

  const types = await db.leaveType.count({ where: { isActive: true, annualQuota: { gt: 0 } } });
  if (types === 0) return fail("There is no active leave type with a yearly quota yet. Add leave types first.");
  const employees = await db.employee.findMany({ where: { status: { not: "EXITED" } }, select: { id: true, dateOfJoining: true, dateOfLeaving: true, gender: true, status: true } });
  const totals = { employees: employees.length, created: 0, existing: 0, skipped: 0 };
  for (const e of employees) {
    const r = await ensureYearlyGrant(db, e, year.data, today, actor.id);
    totals.created += r.created;
    totals.existing += r.existing;
    totals.skipped += r.skipped;
  }
  await logAudit({ userId: actor.id, action: "leave.grant.run", entity: "leave_year", entityId: String(year.data), detail: totals });
  return {
    ok: true,
    counts: totals,
    message:
      totals.created === 0
        ? `Nothing to do: everyone already has their ${year.data} balances (${totals.employees} employees checked).`
        : `Granted ${totals.created} balance${totals.created === 1 ? "" : "s"} for ${year.data} to ${totals.employees} employees (${totals.existing} already existed, ${totals.skipped} not applicable).`,
  };
}

/** Moves each type's unused balance (up to its carry-forward limit) from `fromYear` into the next year. Idempotent. */
export async function runCarryForward(actor: Actor, rawFromYear: unknown): Promise<LeaveResult> {
  const denied = requireManager(actor);
  if (denied) return denied;
  const year = yearSchema.safeParse(rawFromYear);
  if (!year.success) return fail(firstIssue(year.error.issues));
  const today = istToday();
  if (year.data + 1 > yearOf(today) + 1) return fail(`Balances can only be carried forward into ${yearOf(today) + 1} at the latest.`);
  if (year.data >= yearOf(today) + 1) return fail("Choose a year that has already started.");

  const withLimit = await db.leaveType.count({ where: { isActive: true, carryForwardLimit: { gt: 0 } } });
  if (withLimit === 0) return fail("No active leave type has a carry-forward limit, so nothing can be carried forward. Set a limit on a leave type first.");
  const result = await carryForwardYear(db, year.data, actor.id);
  await logAudit({ userId: actor.id, action: "leave.carry_forward.run", entity: "leave_year", entityId: String(year.data), detail: { ...result, toYear: year.data + 1 } });
  return {
    ok: true,
    counts: { ...result },
    message:
      result.created === 0 && result.alreadyDone > 0
        ? `Already done: ${year.data} balances were carried into ${year.data + 1} earlier.`
        : result.created === 0
          ? `Nothing to carry forward from ${year.data}: no one has unused days on a type with a carry-forward limit.`
          : `Carried forward ${result.created} balance${result.created === 1 ? "" : "s"} from ${year.data} into ${year.data + 1} (${result.alreadyDone} were already done, ${result.nothingToCarry} had nothing to carry).`,
  };
}

/** HR / Admin: add or take away days, with a mandatory reason. Always a new ledger row, never an edit. */
export async function adjustBalance(actor: Actor, raw: unknown): Promise<LeaveResult> {
  const denied = requireManager(actor);
  if (denied) return denied;
  const parsed = adjustSchema.safeParse(raw);
  if (!parsed.success) return fail(firstIssue(parsed.error.issues));
  const input = parsed.data;
  const today = istToday();
  if (input.year > yearOf(today) + 1) return fail(`Choose a year up to ${yearOf(today) + 1}.`);

  const [employee, type] = await Promise.all([
    db.employee.findUnique({ where: { id: input.employeeId }, select: { id: true, firstName: true, lastName: true, userId: true } }),
    db.leaveType.findUnique({ where: { id: input.leaveTypeId }, select: { id: true, name: true, allowNegativeBalance: true } }),
  ]);
  if (!employee) return fail("This employee could not be found.");
  if (!type) return fail("This leave type could not be found.");

  try {
    await db.$transaction(async (tx) => {
      await lockEmployee(tx, employee.id);
      const current = await balanceOf(tx, employee.id, type.id, input.year);
      const problem = checkAdjustment({ days: input.days, reason: input.reason, currentBalance: current, allowNegativeBalance: type.allowNegativeBalance });
      if (problem) throw new InvalidRequest([problem]);
      await tx.leaveBalanceEntry.create({
        data: { employeeId: employee.id, leaveTypeId: type.id, year: input.year, kind: "ADJUSTMENT", days: input.days, note: input.reason, createdById: actor.id },
      });
    });
  } catch (error) {
    if (error instanceof InvalidRequest) return fail(error.errors[0]);
    throw error;
  }

  await logAudit({ userId: actor.id, action: "leave.balance.adjusted", entity: "employee", entityId: employee.id, detail: { leaveTypeId: type.id, year: input.year, days: input.days } });
  if (employee.userId) {
    await notify({
      userId: employee.userId,
      type: "leave.adjusted",
      title: `Your ${type.name} balance was adjusted`,
      body: `${actor.name} ${input.days > 0 ? "added" : "took away"} ${formatDays(Math.abs(input.days))} ${input.days > 0 ? "to" : "from"} your ${type.name} balance for ${input.year}.\n\nReason: ${input.reason}`,
      linkPath: "/modules/leave",
    });
  }
  return { ok: true, message: `${input.days > 0 ? "Added" : "Took away"} ${formatDays(Math.abs(input.days))} ${input.days > 0 ? "to" : "from"} ${type.name} for ${employee.firstName} ${employee.lastName} (${input.year}).` };
}

/** The optional "Add suggested example types" button. Skips anything whose name or code already exists. Never runs by itself. */
export async function createExampleTypes(actor: Actor): Promise<LeaveResult> {
  const denied = requireManager(actor);
  if (denied) return denied;
  const existing = await db.leaveType.findMany({ select: { name: true, code: true } });
  const names = new Set(existing.map((t) => t.name.toLowerCase()));
  const codes = new Set(existing.map((t) => t.code.toLowerCase()));
  const created: string[] = [];
  for (const t of EXAMPLE_LEAVE_TYPES) {
    if (names.has(t.name.toLowerCase()) || codes.has(t.code.toLowerCase())) continue;
    await db.leaveType.create({ data: t });
    created.push(t.code);
  }
  await logAudit({ userId: actor.id, action: "leave.type.examples_added", entity: "leave_type", detail: { codes: created } });
  return created.length === 0
    ? { ok: true, message: "All the suggested example types already exist, so nothing was added." }
    : { ok: true, counts: { created: created.length }, message: `Added ${created.length} example leave type${created.length === 1 ? "" : "s"}. Edit their quotas and rules to match your company policy.` };
}

import "server-only";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import type { Prisma } from "@/generated/prisma/client";
import type { Role } from "@/lib/rbac/roles";
import { ApprovalError, cancel as cancelApproval, createApproval } from "@/modules/approvals/service";
import { resolveApprovers } from "@/modules/approvals/resolver";
import { notify } from "@/modules/notifications/service";
import { getOffDays } from "@/modules/leave/calendar";
import { getEmployeeById, getEmployeeByUser, listBusyRanges, NO_EMPLOYEE_MESSAGE, type LinkedEmployee } from "./queries";
import { canManageWfh, checkCancel, dbDateToIso, evaluateWfhRequest, formatDateRange, formatWfhDays, isoToDbDate, istToday } from "./rules";
import { applyWfhSchema, cancelWfhSchema } from "./schema";

export type WfhResult = { ok: true; message: string; id?: string } | { ok: false; error: string; errors?: string[] };

export interface Actor {
  id: string;
  name: string;
  role: Role;
}

const fail = (error: string, errors?: string[]): WfhResult => ({ ok: false, error, ...(errors ? { errors } : {}) });
const firstIssue = (issues: Array<{ message: string }>) => issues[0]?.message ?? "Check the details and try again.";

async function lockEmployee(tx: Prisma.TransactionClient, employeeId: string): Promise<void> {
  await tx.$queryRaw`SELECT id::text FROM employees WHERE id = ${employeeId}::uuid FOR UPDATE`;
}

export async function applyForWfh(user: Actor, raw: unknown): Promise<WfhResult> {
  const parsed = applyWfhSchema.safeParse(raw);
  if (!parsed.success) return fail(firstIssue(parsed.error.issues));
  const input = parsed.data;

  const own = await getEmployeeByUser(user.id);
  let employee: LinkedEmployee | null = own;
  const onBehalf = Boolean(input.employeeId && input.employeeId !== own?.id);
  if (onBehalf) {
    if (!canManageWfh(user.role)) return fail("Only HR or an Admin can request work from home on behalf of another employee.");
    employee = await getEmployeeById(input.employeeId as string);
    if (!employee) return fail("This employee could not be found.");
    if (!employee.userId) return fail(`${employee.name} has no portal login linked yet, so the request cannot be routed for approval. Link a login in Employee master first.`);
  }
  if (!employee) return fail(NO_EMPLOYEE_MESSAGE);
  const requesterUserId = employee.userId ?? user.id;
  const today = istToday();
  const holidays = input.endDate >= input.startDate ? await getOffDays(input.startDate, input.endDate) : new Set<string>();

  let createdId: string;
  let days: number;
  try {
    const created = await db.$transaction(async (tx) => {
      await lockEmployee(tx, employee.id);
      const existing = await listBusyRangesIn(tx, employee.id);
      const evaluation = evaluateWfhRequest({
        today,
        employee: { dateOfJoining: employee.dateOfJoining, dateOfLeaving: employee.dateOfLeaving, status: employee.status },
        startDate: input.startDate,
        endDate: input.endDate,
        reason: input.reason,
        holidays,
        existing,
      });
      if (!evaluation.ok) throw Object.assign(new Error(evaluation.errors[0]), { errors: evaluation.errors });
      const row = await tx.wfhRequest.create({
        data: {
          employeeId: employee.id,
          startDate: isoToDbDate(input.startDate),
          endDate: isoToDbDate(input.endDate),
          days: evaluation.days,
          reason: input.reason,
          appliedById: user.id,
        },
        select: { id: true },
      });
      return { id: row.id, days: evaluation.days };
    });
    createdId = created.id;
    days = created.days;
  } catch (error) {
    if (error instanceof Error && "errors" in error && Array.isArray((error as { errors: unknown }).errors)) {
      const errors = (error as { errors: string[] }).errors;
      return fail(errors.join(" "), errors);
    }
    throw error;
  }

  const range = formatDateRange(input.startDate, input.endDate);
  try {
    const steps = await resolveApprovers("wfh", requesterUserId);
    const { id: approvalId } = await createApproval({
      typeKey: "wfh",
      subjectType: "wfh_request",
      subjectId: createdId,
      requesterId: requesterUserId,
      title: `Work from home, ${range}`,
      summary: `${employee.name} asks to work from home for ${formatWfhDays(days)} (${range}).`,
      payload: { from: input.startDate, to: input.endDate, days, reason: input.reason, ...(onBehalf ? { appliedBy: user.name } : {}) },
      steps,
    });
    await db.wfhRequest.update({ where: { id: createdId }, data: { approvalRequestId: approvalId } });
  } catch (error) {
    await db.wfhRequest.deleteMany({ where: { id: createdId, approvalRequestId: null } });
    if (error instanceof ApprovalError) return fail(`The request could not be sent for approval: ${error.message} Please ask HR for help.`);
    throw error;
  }

  await logAudit({
    userId: user.id,
    action: "wfh.applied",
    entity: "wfh_request",
    entityId: createdId,
    detail: { employeeId: employee.id, from: input.startDate, to: input.endDate, days, onBehalf },
  });
  if (onBehalf && employee.userId) {
    await notify({
      userId: employee.userId,
      type: "wfh.applied_for_you",
      title: `${user.name} requested work from home for you`,
      body: `${formatWfhDays(days)} from ${range}. It is now waiting for approval.`,
      linkPath: `/modules/wfh/${createdId}`,
    });
  }
  return {
    ok: true,
    id: createdId,
    message: onBehalf
      ? `Work-from-home request sent for ${employee.name}: ${formatWfhDays(days)}. Their approvers have been notified.`
      : `Work-from-home request sent: ${formatWfhDays(days)}. Your approvers have been notified.`,
  };
}

async function listBusyRangesIn(tx: Prisma.TransactionClient, employeeId: string) {
  // The transaction client has the same delegates; listBusyRanges uses the global client, which is fine for a read
  // after the employee row is locked only if we query through tx. Re-query here so the lock covers the overlap check.
  const [wfh, leave] = await Promise.all([
    tx.wfhRequest.findMany({
      where: { employeeId, status: { in: ["PENDING", "APPROVED"] } },
      select: { startDate: true, endDate: true, status: true },
    }),
    tx.leaveRequest.findMany({
      where: { employeeId, status: { in: ["PENDING", "APPROVED"] } },
      select: { startDate: true, endDate: true, status: true, leaveType: { select: { name: true } } },
    }),
  ]);
  return [
    ...wfh.map((r) => ({
      startDate: dbDateToIso(r.startDate),
      endDate: dbDateToIso(r.endDate),
      status: r.status as "PENDING" | "APPROVED",
      label: "another work-from-home request",
    })),
    ...leave.map((r) => ({
      startDate: dbDateToIso(r.startDate),
      endDate: dbDateToIso(r.endDate),
      status: r.status as "PENDING" | "APPROVED",
      label: r.leaveType.name,
    })),
  ];
}

export async function cancelWfh(user: Actor, raw: unknown): Promise<WfhResult> {
  const parsed = cancelWfhSchema.safeParse(raw);
  if (!parsed.success) return fail(firstIssue(parsed.error.issues));
  const { requestId, reason } = parsed.data;

  const row = await db.wfhRequest.findUnique({
    where: { id: requestId },
    include: { employee: { select: { userId: true, firstName: true, lastName: true } } },
  });
  const actorIsOwner = row?.employee.userId === user.id;
  if (!row || (!actorIsOwner && !canManageWfh(user.role))) return fail("This work-from-home request could not be found.");

  const today = istToday();
  const check = checkCancel({
    status: row.status,
    startDate: dbDateToIso(row.startDate),
    today,
    actorIsOwner,
    actorRole: user.role,
    reason,
  });
  if (!check.ok) return fail(check.error);

  const range = formatDateRange(dbDateToIso(row.startDate), dbDateToIso(row.endDate));
  const link = `/modules/wfh/${row.id}`;

  if (check.needsApprovalCancel) {
    if (row.approvalRequestId) {
      const result = await cancelApproval({ requestId: row.approvalRequestId, actorId: user.id, allowRoles: ["HR"] });
      if (!result.ok) return fail(result.error);
    } else {
      const updated = await db.wfhRequest.updateMany({ where: { id: row.id, status: "PENDING" }, data: { status: "CANCELLED", cancelledAt: new Date() } });
      if (updated.count !== 1) return fail("This request was just decided and can no longer be cancelled.");
    }
    await db.wfhRequest.updateMany({ where: { id: row.id, status: "CANCELLED" }, data: { cancelReason: reason || null } });
    await logAudit({ userId: user.id, action: "wfh.cancelled", entity: "wfh_request", entityId: row.id, detail: { wasApproved: false, byOwner: actorIsOwner } });
    return { ok: true, id: row.id, message: "Work-from-home request cancelled." };
  }

  const updated = await db.wfhRequest.updateMany({
    where: { id: row.id, status: "APPROVED" },
    data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason || null },
  });
  if (updated.count !== 1) return fail("This request was just changed by someone else. Please refresh the page.");

  await logAudit({ userId: user.id, action: "wfh.cancelled", entity: "wfh_request", entityId: row.id, detail: { wasApproved: true, byOwner: actorIsOwner } });
  const fullName = `${row.employee.firstName} ${row.employee.lastName}`.trim();
  if (!actorIsOwner && row.employee.userId) {
    await notify({
      userId: row.employee.userId,
      type: "wfh.cancelled",
      title: "Your work from home was cancelled",
      body: `${user.name} cancelled your approved work from home for ${range}.\n\nReason: ${reason}`,
      linkPath: link,
      email: true,
    });
  }
  if (actorIsOwner && row.approvalRequestId) {
    const deciders = await db.approvalStep.findMany({ where: { requestId: row.approvalRequestId, decidedById: { not: null } }, select: { decidedById: true } });
    const userIds = [...new Set(deciders.map((d) => d.decidedById).filter((id): id is string => !!id && id !== user.id))];
    if (userIds.length > 0) {
      await notify({
        userIds,
        type: "wfh.cancelled",
        title: `${fullName} cancelled approved work from home`,
        body: `${fullName} cancelled their approved work from home for ${range}. Nothing is needed from you.`,
        linkPath: link,
      });
    }
  }
  return { ok: true, id: row.id, message: "Approved work from home cancelled." };
}

// listBusyRanges is used by the apply dialog context (reads outside a write).
export { listBusyRanges };

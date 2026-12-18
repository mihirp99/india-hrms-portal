import "server-only";

import { randomUUID } from "node:crypto";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import type { Role } from "@/lib/rbac/roles";
import { ApprovalError, cancel as cancelApproval, createApproval } from "@/modules/approvals/service";
import { resolveApprovers } from "@/modules/approvals/resolver";
import { requireLinkedEmployee } from "@/modules/attendance/queries";
import { formatDateTimeIST } from "@/lib/format";
import { dbDateToIso, isoToDbDate } from "@/modules/leave/rules";
import { notify } from "@/modules/notifications/service";
import type { PunchKind } from "@/modules/attendance/rules";
import { applySchema, cancelSchema } from "./schema";
import { istToday } from "@/modules/attendance/rules";
import {
  PUNCH_KIND_LABELS,
  canManageRegularisation,
  checkCancel,
  checkDateAllowed,
  formatPunchList,
  istDateAndTime,
  validateRequestedPunches,
  type RequestedPunch,
} from "./rules";

export interface Actor {
  id: string;
  name: string;
  role: Role;
}

export type Result = { ok: true; id: string; message: string } | { ok: false; error: string };

function fail(error: string): Result {
  return { ok: false, error };
}

export async function applyRegularisation(user: Actor, raw: unknown): Promise<Result> {
  const parsed = applySchema.safeParse(raw);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the details and try again.");
  const input = parsed.data;
  const manage = canManageRegularisation(user.role);
  const today = istToday();

  const dateErr = checkDateAllowed({ date: input.date, today, actorCanManage: manage });
  if (dateErr) return fail(dateErr);

  let employee: { id: string; name: string; code: string; userId: string | null };
  const onBehalf = Boolean(input.employeeId);
  if (onBehalf) {
    if (!manage) return fail("Only HR or an Admin can raise a regularisation for someone else.");
    const emp = await db.employee.findUnique({
      where: { id: input.employeeId },
      select: { id: true, firstName: true, lastName: true, employeeCode: true, status: true, userId: true },
    });
    if (!emp || emp.status === "EXITED") return fail("Unknown employee.");
    employee = { id: emp.id, name: `${emp.firstName} ${emp.lastName}`.trim(), code: emp.employeeCode, userId: emp.userId };
  } else {
    const linked = await requireLinkedEmployee(user.id);
    if (!linked) {
      return fail("Your login is not linked to an employee record. Ask HR to link it in Employee master before using regularisation.");
    }
    employee = { id: linked.id, name: linked.name, code: linked.code, userId: user.id };
  }

  const requested: RequestedPunch[] = [];
  for (const line of input.punches) {
    const at = istDateAndTime(input.date, line.time);
    if (!at) return fail(`Invalid time ${line.time}. Use HH:MM in India Standard Time.`);
    requested.push({ kind: line.kind, punchedAt: at });
  }

  const day = await db.attendanceDay.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date: isoToDbDate(input.date) } },
    select: { id: true },
  });
  const existing = day
    ? await db.attendancePunch.findMany({ where: { dayId: day.id }, orderBy: { punchedAt: "asc" } })
    : [];
  const sequenceErr = validateRequestedPunches(
    existing.map((p) => ({ kind: p.kind as PunchKind, punchedAt: p.punchedAt })),
    requested,
    input.date,
  );
  if (sequenceErr) return fail(sequenceErr);

  const pending = await db.regularisationRequest.findFirst({
    where: { employeeId: employee.id, date: isoToDbDate(input.date), status: "PENDING" },
    select: { id: true },
  });
  if (pending) return fail("There is already a regularisation waiting for approval for this day. Cancel it or wait for a decision.");

  const punchesJson = requested.map((p) => ({ kind: p.kind, punchedAt: p.punchedAt.toISOString() }));
  const id = randomUUID();
  await db.regularisationRequest.create({
    data: {
      id,
      employeeId: employee.id,
      date: isoToDbDate(input.date),
      reason: input.reason,
      punches: punchesJson,
      appliedById: user.id,
    },
  });

  const punchLabel = formatPunchList(requested);
  const requesterId = employee.userId ?? user.id;
  try {
    const steps = await resolveApprovers("regularisation", requesterId);
    const { id: approvalId } = await createApproval({
      typeKey: "regularisation",
      subjectType: "regularisation_request",
      subjectId: id,
      requesterId,
      title: `Attendance regularisation, ${input.date}`,
      summary: `${employee.name} (${employee.code}): ${punchLabel}. ${onBehalf ? `Raised by ${user.name} on their behalf. ` : ""}Reason: ${input.reason}`,
      payload: {
        date: input.date,
        punches: requested.map((p) => ({ kind: p.kind, label: PUNCH_KIND_LABELS[p.kind], at: formatDateTimeIST(p.punchedAt) })),
        reason: input.reason,
        ...(onBehalf ? { appliedBy: user.name } : {}),
        employeeName: employee.name,
        employeeCode: employee.code,
      },
      steps,
    });
    await db.regularisationRequest.update({ where: { id }, data: { approvalRequestId: approvalId } });
  } catch (error) {
    await db.regularisationRequest.deleteMany({ where: { id, approvalRequestId: null } });
    if (error instanceof ApprovalError) {
      return fail(`The request could not be sent for approval: ${error.message} Please ask HR for help.`);
    }
    throw error;
  }

  await logAudit({
    userId: user.id,
    action: "regularisation.applied",
    entity: "regularisation_request",
    entityId: id,
    detail: { employeeId: employee.id, date: input.date, punchCount: requested.length, onBehalf },
  });

  if (onBehalf && employee.userId && employee.userId !== user.id) {
    await notify({
      userId: employee.userId,
      type: "regularisation.applied_for_you",
      title: `${user.name} raised an attendance regularisation for you`,
      body: `For ${input.date}: ${punchLabel}.\n\nReason: ${input.reason}`,
      linkPath: `/modules/regularisation/${id}`,
    });
  }

  return {
    ok: true,
    id,
    message: onBehalf
      ? `Regularisation sent for ${employee.name}. Approvers have been notified.`
      : "Regularisation sent. Your approvers have been notified.",
  };
}

export async function cancelRegularisation(user: Actor, raw: unknown): Promise<Result> {
  const parsed = cancelSchema.safeParse(raw);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the details and try again.");
  const { requestId, reason } = parsed.data;

  const req = await db.regularisationRequest.findUnique({
    where: { id: requestId },
    include: { employee: { select: { userId: true, firstName: true, lastName: true } } },
  });
  const actorIsOwner = req?.employee.userId === user.id || req?.appliedById === user.id;
  if (!req || (!actorIsOwner && !canManageRegularisation(user.role))) {
    return fail("This regularisation request could not be found.");
  }

  const check = checkCancel({ status: req.status, actorIsOwner: Boolean(actorIsOwner), actorRole: user.role });
  if (!check.ok) return fail(check.error);

  if (req.approvalRequestId) {
    const result = await cancelApproval({ requestId: req.approvalRequestId, actorId: user.id, allowRoles: ["HR"] });
    if (!result.ok) return fail(result.error);
  } else {
    const updated = await db.regularisationRequest.updateMany({
      where: { id: req.id, status: "PENDING" },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    if (updated.count !== 1) return fail("This request was just decided and can no longer be cancelled.");
  }

  await db.regularisationRequest.updateMany({
    where: { id: req.id, status: "CANCELLED" },
    data: { cancelReason: reason || null },
  });
  await logAudit({
    userId: user.id,
    action: "regularisation.cancelled",
    entity: "regularisation_request",
    entityId: req.id,
    detail: { date: dbDateToIso(req.date), byOwner: Boolean(actorIsOwner) },
  });
  return { ok: true, id: req.id, message: "Regularisation cancelled." };
}

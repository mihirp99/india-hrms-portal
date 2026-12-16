"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { canManageLeave } from "./rules";
import { idSchema, leaveTypeSchema } from "./schema";
import { adjustBalance, applyForLeave, cancelLeave, loadPolicyLeaveTypes, runCarryForward, runMonthlyAccrual, runYearlyGrant, type LeaveResult } from "./service";

/**
 * Screen actions for Leave management. Every one starts with requireModule("leave") (all signed-in roles may open the
 * module), and the ones that change leave types, balances or holidays re-check Admin / HR on the server.
 * The rules live in rules.ts and the service re-reads everything from the database, so nothing the browser sends is trusted.
 */

export interface LeaveActionResult {
  ok?: boolean;
  error?: string;
  errors?: string[];
  message?: string;
  id?: string;
  counts?: Record<string, number>;
}

function refresh(requestId?: string) {
  revalidatePath("/modules/leave", "layout");
  if (requestId) revalidatePath(`/modules/leave/${requestId}`);
  revalidatePath("/modules/approvals");
  revalidatePath("/", "layout");
}

function toResult(result: LeaveResult): LeaveActionResult {
  return result.ok ? { ok: true, message: result.message, id: result.id, counts: result.counts } : { error: result.error, errors: result.errors };
}

export async function applyLeaveAction(input: unknown): Promise<LeaveActionResult> {
  const user = await requireModule("leave");
  const result = await applyForLeave(user, input);
  if (result.ok) refresh(result.id);
  return toResult(result);
}

export async function cancelLeaveAction(requestId: string, reason: string): Promise<LeaveActionResult> {
  const user = await requireModule("leave");
  const result = await cancelLeave(user, { requestId, reason });
  refresh(requestId);
  return toResult(result);
}

export async function runYearlyGrantAction(year: number): Promise<LeaveActionResult> {
  const user = await requireModule("leave");
  const result = await runYearlyGrant(user, year);
  if (result.ok) refresh();
  return toResult(result);
}

export async function runCarryForwardAction(fromYear: number): Promise<LeaveActionResult> {
  const user = await requireModule("leave");
  const result = await runCarryForward(user, fromYear);
  if (result.ok) refresh();
  return toResult(result);
}

export async function adjustBalanceAction(input: unknown): Promise<LeaveActionResult> {
  const user = await requireModule("leave");
  const result = await adjustBalance(user, input);
  if (result.ok) refresh();
  return toResult(result);
}

export async function loadPolicyLeaveTypesAction(): Promise<LeaveActionResult> {
  const user = await requireModule("leave");
  const result = await loadPolicyLeaveTypes(user);
  if (result.ok) refresh();
  return toResult(result);
}

export async function runMonthlyAccrualAction(fromYear?: number): Promise<LeaveActionResult> {
  const user = await requireModule("leave");
  const result = await runMonthlyAccrual(user, fromYear);
  if (result.ok) refresh();
  return toResult(result);
}

// ------------------------------------------------------------------ leave types (Admin / HR)

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

export async function saveLeaveTypeAction(idInput: string | null, input: unknown): Promise<LeaveActionResult> {
  const user = await requireModule("leave");
  if (!canManageLeave(user.role)) return { error: "Only HR or an Admin can manage leave types." };
  const parsed = leaveTypeSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  const data = parsed.data;

  let id: string | null = null;
  if (idInput) {
    const checked = idSchema.safeParse(idInput);
    if (!checked.success) return { error: "Unknown leave type." };
    if (!(await db.leaveType.findUnique({ where: { id: checked.data }, select: { id: true } }))) return { error: "This leave type no longer exists." };
    id = checked.data;
  }

  const clash = await db.leaveType.findFirst({
    where: { id: id ? { not: id } : undefined, OR: [{ name: { equals: data.name, mode: "insensitive" } }, { code: { equals: data.code, mode: "insensitive" } }] },
    select: { name: true, code: true },
  });
  if (clash) return { error: clash.name.toLowerCase() === data.name.toLowerCase() ? `A leave type named "${clash.name}" already exists.` : `The code ${data.code} is already used by ${clash.name}.` };

  try {
    const saved = id ? await db.leaveType.update({ where: { id }, data, select: { id: true } }) : await db.leaveType.create({ data, select: { id: true } });
    await logAudit({
      userId: user.id,
      action: id ? "leave.type.updated" : "leave.type.created",
      entity: "leave_type",
      entityId: saved.id,
      detail: { code: data.code, annualQuota: data.annualQuota, carryForwardLimit: data.carryForwardLimit },
    });
    refresh();
    return { ok: true, id: saved.id, message: id ? "Leave type saved. Balances already granted are not changed; use a balance adjustment to correct them." : "Leave type added." };
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "That leave type name or code is already in use." };
    throw error;
  }
}

export async function setLeaveTypeActiveAction(idInput: string, active: boolean): Promise<LeaveActionResult> {
  const user = await requireModule("leave");
  if (!canManageLeave(user.role)) return { error: "Only HR or an Admin can manage leave types." };
  const id = idSchema.safeParse(idInput);
  if (!id.success) return { error: "Unknown leave type." };
  const type = await db.leaveType.findUnique({ where: { id: id.data }, select: { id: true, name: true, isActive: true } });
  if (!type) return { error: "This leave type no longer exists." };
  if (type.isActive === active) return { ok: true, message: `${type.name} is already ${active ? "active" : "inactive"}.` };
  await db.leaveType.update({ where: { id: type.id }, data: { isActive: active } });
  await logAudit({ userId: user.id, action: active ? "leave.type.activated" : "leave.type.deactivated", entity: "leave_type", entityId: type.id });
  refresh();
  return { ok: true, message: active ? `${type.name} is active again.` : `${type.name} is now inactive. Nobody can apply for it, and existing balances and requests are kept.` };
}

export async function deleteLeaveTypeAction(idInput: string): Promise<LeaveActionResult> {
  const user = await requireModule("leave");
  if (!canManageLeave(user.role)) return { error: "Only HR or an Admin can manage leave types." };
  const id = idSchema.safeParse(idInput);
  if (!id.success) return { error: "Unknown leave type." };
  const type = await db.leaveType.findUnique({ where: { id: id.data }, include: { _count: { select: { requests: true, entries: true } } } });
  if (!type) return { error: "This leave type no longer exists." };
  if (type._count.requests + type._count.entries > 0) return { error: "This leave type has balances or leave requests, so it cannot be deleted. Deactivate it instead." };
  try {
    await db.leaveType.delete({ where: { id: type.id } });
  } catch (error) {
    // The foreign keys (restrict) still protect the data if someone used the type a moment ago.
    if (typeof error === "object" && error !== null && (error as { code?: string }).code === "P2003") return { error: "This leave type is now in use, so it cannot be deleted. Deactivate it instead." };
    throw error;
  }
  await logAudit({ userId: user.id, action: "leave.type.deleted", entity: "leave_type", entityId: type.id, detail: { code: type.code } });
  refresh();
  return { ok: true, message: `${type.name} was deleted.` };
}

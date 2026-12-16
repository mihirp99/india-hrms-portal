"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { hashPassword } from "@/lib/auth/password";
import { generateTempPassword } from "@/lib/auth/password-policy";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { ROLE_LABELS, type Role } from "@/lib/rbac/roles";
import { checkUserChange, type AccountStatus, type UserChange } from "./rules";
import { accessActionSchema, createUserSchema, roleSchema, userIdSchema } from "./schema";

/**
 * Admin user management. EVERY action starts with requireModule("users"), which only lets Admins through
 * (the registry decides) - the buttons being hidden for other roles is not the security.
 */

export interface UserActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
  /** Shown once to the Admin; only a hash is stored. */
  tempPassword?: string;
  userName?: string;
  userEmail?: string;
}

const PAGE = "/modules/users";

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

export async function createUserAction(_prev: UserActionResult, formData: FormData): Promise<UserActionResult> {
  const admin = await requireModule("users");

  const parsed = createUserSchema.safeParse({ name: formData.get("name"), email: formData.get("email"), role: formData.get("role") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  const tempPassword = generateTempPassword();
  try {
    const created = await db.user.create({
      data: { ...parsed.data, passwordHash: await hashPassword(tempPassword), mustChangePassword: true },
      select: { id: true, name: true, email: true, role: true },
    });
    await logAudit({ userId: admin.id, action: "user.created", entity: "user", entityId: created.id, detail: { email: created.email, role: created.role } });
    revalidatePath(PAGE);
    return { ok: true, message: `Account created for ${created.name}.`, tempPassword, userName: created.name, userEmail: created.email };
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "An account with this email already exists." };
    throw error;
  }
}

interface TargetUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: AccountStatus;
}

async function loadTargetAndCheck(adminId: string, userId: string, change: UserChange): Promise<{ error: string } | { target: TargetUser }> {
  const id = userIdSchema.safeParse(userId);
  if (!id.success) return { error: "Unknown user." };

  const target = await db.user.findUnique({ where: { id: id.data }, select: { id: true, name: true, email: true, role: true, status: true } });
  if (!target) return { error: "This user no longer exists." };

  const otherActiveAdmins = await db.user.count({ where: { role: "ADMIN", status: "ACTIVE", id: { not: target.id } } });
  const problem = checkUserChange({ actorId: adminId, target, change, otherActiveAdmins });
  return problem ? { error: problem } : { target };
}

export async function changeUserRoleAction(userId: string, role: string): Promise<UserActionResult> {
  const admin = await requireModule("users");
  const parsedRole = roleSchema.safeParse(role);
  if (!parsedRole.success) return { error: "Choose a role." };

  const checked = await loadTargetAndCheck(admin.id, userId, { type: "role", role: parsedRole.data });
  if ("error" in checked) return { error: checked.error };

  await db.user.update({ where: { id: checked.target.id }, data: { role: parsedRole.data } });
  await logAudit({
    userId: admin.id,
    action: "user.role_changed",
    entity: "user",
    entityId: checked.target.id,
    detail: { email: checked.target.email, from: checked.target.role, to: parsedRole.data },
  });
  revalidatePath(PAGE);
  return { ok: true, message: `${checked.target.name} is now ${ROLE_LABELS[parsedRole.data]}. The change applies on their next page load.` };
}

const ACCESS_STATUS = { lock: "LOCKED", deactivate: "DEACTIVATED", activate: "ACTIVE" } as const;
const ACCESS_MESSAGE = {
  lock: "is locked and cannot sign in until you reactivate the account.",
  deactivate: "is deactivated and cannot sign in.",
  activate: "can sign in again.",
  "clear-lockout": "can try signing in again.",
} as const;

export async function setUserAccessAction(userId: string, action: string): Promise<UserActionResult> {
  const admin = await requireModule("users");
  const parsed = accessActionSchema.safeParse(action);
  if (!parsed.success) return { error: "Unknown action." };

  if (parsed.data === "clear-lockout") {
    const id = userIdSchema.safeParse(userId);
    if (!id.success) return { error: "Unknown user." };
    const target = await db.user.findUnique({ where: { id: id.data }, select: { id: true, name: true, email: true } });
    if (!target) return { error: "This user no longer exists." };
    await db.user.update({ where: { id: target.id }, data: { failedLoginCount: 0, lockedUntil: null } });
    await logAudit({ userId: admin.id, action: "user.lockout_cleared", entity: "user", entityId: target.id, detail: { email: target.email } });
    revalidatePath(PAGE);
    return { ok: true, message: `${target.name} ${ACCESS_MESSAGE["clear-lockout"]}` };
  }

  const status = ACCESS_STATUS[parsed.data];
  const checked = await loadTargetAndCheck(admin.id, userId, { type: "status", status });
  if ("error" in checked) return { error: checked.error };

  await db.user.update({
    where: { id: checked.target.id },
    data: { status, ...(status === "ACTIVE" ? { failedLoginCount: 0, lockedUntil: null } : {}) },
  });
  await logAudit({
    userId: admin.id,
    action: `user.${parsed.data === "activate" ? "activated" : parsed.data === "lock" ? "locked" : "deactivated"}`,
    entity: "user",
    entityId: checked.target.id,
    detail: { email: checked.target.email, from: checked.target.status, to: status },
  });
  revalidatePath(PAGE);
  return { ok: true, message: `${checked.target.name} ${ACCESS_MESSAGE[parsed.data]}` };
}

export async function resetUserPasswordAction(userId: string): Promise<UserActionResult> {
  const admin = await requireModule("users");
  const checked = await loadTargetAndCheck(admin.id, userId, { type: "reset-password" });
  if ("error" in checked) return { error: checked.error };

  const tempPassword = generateTempPassword();
  await db.user.update({
    where: { id: checked.target.id },
    data: { passwordHash: await hashPassword(tempPassword), mustChangePassword: true, failedLoginCount: 0, lockedUntil: null },
  });
  await logAudit({ userId: admin.id, action: "user.password_reset", entity: "user", entityId: checked.target.id, detail: { email: checked.target.email } });
  revalidatePath(PAGE);
  return { ok: true, message: `Temporary password created for ${checked.target.name}.`, tempPassword, userName: checked.target.name, userEmail: checked.target.email };
}

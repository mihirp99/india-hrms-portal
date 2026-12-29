"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { hashPassword } from "@/lib/auth/password";
import { generateTempPassword } from "@/lib/auth/password-policy";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { ROLE_LABELS, type Role } from "@/lib/rbac/roles";
import { prepareNewUser } from "./provision";
import { defaultModuleKeys, sanitizeModuleKeys } from "./modules";
import { assignableUserRoles, canAssignModules, canManageAccount, canManageUsers, checkUserChange, type AccountStatus, type UserChange } from "./rules";
import { accessActionSchema, createUserSchema, roleSchema, userIdSchema } from "./schema";

/**
 * User management for Admin, Super Admin and Technical Admin (IT). EVERY action starts with requireModule("users"), which only lets those roles through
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

async function requireAdminUsers() {
  const user = await requireModule("users");
  if (!canManageUsers(user.role)) return null;
  return user;
}

export async function createUserAction(_prev: UserActionResult, formData: FormData): Promise<UserActionResult> {
  const admin = await requireAdminUsers();
  if (!admin) return { error: "Only an Admin, Super Admin or Technical Admin (IT) can create a portal user." };

  const parsed = createUserSchema.safeParse({ name: formData.get("name"), email: formData.get("email"), role: formData.get("role") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  if (parsed.data.role === "SUPER_ADMIN" && admin.role !== "SUPER_ADMIN") return { error: "Only a Super Admin can create a Super Admin account." };
  if (!assignableUserRoles(admin.role).includes(parsed.data.role)) return { error: `Your role cannot create a ${ROLE_LABELS[parsed.data.role]} account. Ask an Admin.` };
  const modules = canAssignModules(admin.role)
    ? sanitizeModuleKeys(parsed.data.role, formData.getAll("modules").map(String))
    : defaultModuleKeys(parsed.data.role);
  if (modules.filter((key) => key !== "notifications").length === 0) return { error: "Choose at least one module for this person." };

  const { data, tempPassword } = await prepareNewUser(parsed.data);
  try {
    const created = await db.user.create({
      data: {
        ...data,
        moduleAccessRestricted: true,
        moduleAccess: { create: modules.map((moduleKey) => ({ moduleKey })) },
      },
      select: { id: true, name: true, email: true, role: true },
    });
    await logAudit({ userId: admin.id, action: "user.created", entity: "user", entityId: created.id, detail: { email: created.email, role: created.role, modules } });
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

async function loadTargetAndCheck(actor: { id: string; role: Role }, userId: string, change: UserChange): Promise<{ error: string } | { target: TargetUser }> {
  const adminId = actor.id;
  const id = userIdSchema.safeParse(userId);
  if (!id.success) return { error: "Unknown user." };

  const target = await db.user.findUnique({ where: { id: id.data }, select: { id: true, name: true, email: true, role: true, status: true } });
  if (!target) return { error: "This user no longer exists." };
  if (target.role === "SUPER_ADMIN" && actor.role !== "SUPER_ADMIN") return { error: "Only a Super Admin can change a Super Admin account." };
  if (change.type === "role" && change.role === "SUPER_ADMIN" && actor.role !== "SUPER_ADMIN") return { error: "Only a Super Admin can give the Super Admin role." };
  if (!canManageAccount(actor.role, target.role)) return { error: `Your role cannot change a ${ROLE_LABELS[target.role]} account. Ask an Admin.` };
  if (change.type === "role" && !assignableUserRoles(actor.role).includes(change.role)) return { error: `Your role cannot give the ${ROLE_LABELS[change.role]} role. Ask an Admin.` };

  const otherActiveAdmins = await db.user.count({ where: { role: "ADMIN", status: "ACTIVE", id: { not: target.id } } });
  const problem = checkUserChange({ actorId: adminId, target, change, otherActiveAdmins });
  return problem ? { error: problem } : { target };
}

export async function changeUserRoleAction(userId: string, role: string): Promise<UserActionResult> {
  const admin = await requireAdminUsers();
  if (!admin) return { error: "Only an Admin, Super Admin or Technical Admin (IT) can change a role." };
  const parsedRole = roleSchema.safeParse(role);
  if (!parsedRole.success) return { error: "Choose a role." };

  const checked = await loadTargetAndCheck(admin, userId, { type: "role", role: parsedRole.data });
  if ("error" in checked) return { error: checked.error };

  const modules = defaultModuleKeys(parsedRole.data);
  await db.$transaction(async (tx) => {
    await tx.userModuleAccess.deleteMany({ where: { userId: checked.target.id } });
    await tx.user.update({
      where: { id: checked.target.id },
      data: {
        role: parsedRole.data,
        moduleAccessRestricted: true,
        moduleAccess: { create: modules.map((moduleKey) => ({ moduleKey })) },
      },
    });
  });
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

const ACCESS_STATUS = { deactivate: "DEACTIVATED", activate: "ACTIVE", delete: "DELETED" } as const;
const ACCESS_MESSAGE = {
  deactivate: "is deactivated and cannot sign in. The account can be reactivated later.",
  delete: "was deleted. Portal access is permanently revoked and the records are kept.",
  activate: "can sign in again.",
  "clear-lockout": "can try signing in again.",
} as const;

export async function setUserAccessAction(userId: string, action: string): Promise<UserActionResult> {
  const actor = await requireModule("users");
  const parsed = accessActionSchema.safeParse(action);
  if (!parsed.success) return { error: "Unknown action." };
  if (!canManageUsers(actor.role)) return { error: "Only an Admin, Super Admin or Technical Admin (IT) can deactivate, delete or reactivate an account." };
  const admin = actor;

  if (parsed.data === "clear-lockout") {
    const id = userIdSchema.safeParse(userId);
    if (!id.success) return { error: "Unknown user." };
    const target = await db.user.findUnique({ where: { id: id.data }, select: { id: true, name: true, email: true, role: true } });
    if (!target) return { error: "This user no longer exists." };
    if (!canManageAccount(actor.role, target.role)) return { error: `Your role cannot change a ${ROLE_LABELS[target.role]} account. Ask an Admin.` };
    await db.user.update({ where: { id: target.id }, data: { failedLoginCount: 0, lockedUntil: null } });
    await logAudit({ userId: admin.id, action: "user.lockout_cleared", entity: "user", entityId: target.id, detail: { email: target.email } });
    revalidatePath(PAGE);
    return { ok: true, message: `${target.name} ${ACCESS_MESSAGE["clear-lockout"]}` };
  }

  const status = ACCESS_STATUS[parsed.data];
  const checked = await loadTargetAndCheck(admin, userId, { type: "status", status });
  if ("error" in checked) return { error: checked.error };

  await db.user.update({
    where: { id: checked.target.id },
    data: { status, ...(status === "ACTIVE" ? { failedLoginCount: 0, lockedUntil: null } : {}) },
  });
  await logAudit({
    userId: admin.id,
    action: `user.${parsed.data === "activate" ? "activated" : parsed.data === "delete" ? "deleted" : "deactivated"}`,
    entity: "user",
    entityId: checked.target.id,
    detail: { email: checked.target.email, from: checked.target.status, to: status },
  });
  revalidatePath(PAGE);
  return { ok: true, message: `${checked.target.name} ${ACCESS_MESSAGE[parsed.data]}` };
}

export async function resetUserPasswordAction(userId: string): Promise<UserActionResult> {
  const admin = await requireModule("users");
  if (!canManageUsers(admin.role)) return { error: "Not allowed." };
  const checked = await loadTargetAndCheck(admin, userId, { type: "reset-password" });
  if ("error" in checked) return { error: checked.error };

  const tempPassword = generateTempPassword();
  await db.user.update({
    where: { id: checked.target.id },
    data: { passwordHash: await hashPassword(tempPassword), mustChangePassword: true, failedLoginCount: 0, lockedUntil: null, sessionVersion: { increment: 1 } },
  });
  await logAudit({ userId: admin.id, action: "user.password_reset", entity: "user", entityId: checked.target.id, detail: { email: checked.target.email } });
  revalidatePath(PAGE);
  return { ok: true, message: `Temporary password created for ${checked.target.name}.`, tempPassword, userName: checked.target.name, userEmail: checked.target.email };
}

export async function updateUserModulesAction(userId: string, modules: string[]): Promise<UserActionResult> {
  const admin = await requireAdminUsers();
  if (!admin || !canAssignModules(admin.role)) return { error: "Only a Super Admin can assign modules." };
  const id = userIdSchema.safeParse(userId);
  if (!id.success) return { error: "Unknown user." };
  const target = await db.user.findUnique({ where: { id: id.data }, select: { id: true, name: true, email: true, role: true } });
  if (!target) return { error: "This user no longer exists." };
  if (target.id === admin.id) return { error: "You cannot change your own module access. Ask another Super Admin." };
  if (target.role === "SUPER_ADMIN" && admin.role !== "SUPER_ADMIN") return { error: "Only a Super Admin can change a Super Admin account." };

  const keys = sanitizeModuleKeys(target.role, modules);
  if (keys.filter((key) => key !== "notifications").length === 0) return { error: "Choose at least one module for this person." };

  await db.$transaction(async (tx) => {
    await tx.userModuleAccess.deleteMany({ where: { userId: target.id } });
    await tx.user.update({
      where: { id: target.id },
      data: { moduleAccessRestricted: true, moduleAccess: { create: keys.map((moduleKey) => ({ moduleKey })) } },
    });
  });
  await logAudit({ userId: admin.id, action: "user.modules_changed", entity: "user", entityId: target.id, detail: { email: target.email, modules: keys } });
  revalidatePath(PAGE);
  return { ok: true, message: `Module access saved for ${target.name}.` };
}

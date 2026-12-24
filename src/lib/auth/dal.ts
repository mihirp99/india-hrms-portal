import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { decryptSession, encryptSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/session";
import { canOpenModule } from "@/modules/registry";
import type { Role } from "@/lib/rbac/roles";

/**
 * DATA ACCESS LAYER for "who is logged in?" - the only place pages and APIs should ask.
 * The session cookie only proves who someone WAS at login; here we re-check the database
 * on every request, so a deactivated user or a changed role takes effect immediately.
 */

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** True right after an Admin created the account or reset the password: the user must pick their own first. */
  mustChangePassword: boolean;
  /** Null means the account is not restricted and may open every module its role allows. */
  assignedModules: string[] | null;
}

export async function createSession(user: { id: string; role: Role }): Promise<void> {
  const record = await db.user.findUnique({ where: { id: user.id }, select: { sessionVersion: true } });
  const token = await encryptSession({ userId: user.id, role: user.role, sessionVersion: record?.sessionVersion ?? 0 });
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions());
}

export async function destroySession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Current user or null. Safe to call many times per request (cached per request). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await decryptSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;

  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      sessionVersion: true,
      mustChangePassword: true,
      moduleAccessRestricted: true,
      moduleAccess: { select: { moduleKey: true } },
    },
  });
  if (!user || user.status !== "ACTIVE" || user.sessionVersion !== session.sessionVersion) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    assignedModules: user.moduleAccessRestricted ? user.moduleAccess.map((row) => row.moduleKey) : null,
  };
});

/** For pages: must be logged in, otherwise go to /login. A temporary password must be replaced first. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  return user;
}

/** For pages: must be logged in AND have one of these roles, otherwise /forbidden. */
export async function requireRole(...allowed: Role[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!allowed.includes(user.role)) {
    await logAudit({ userId: user.id, action: "access.denied", detail: { required: allowed, role: user.role } });
    redirect("/forbidden");
  }
  return user;
}

/** For module pages: the registry decides which roles may open the module, then the user's own checklist. */
export async function requireModule(moduleKey: string): Promise<CurrentUser> {
  const user = await requireUser();
  if (!canOpenModule(user.role, moduleKey, user.assignedModules)) {
    await logAudit({ userId: user.id, action: "access.denied", entity: "module", entityId: moduleKey, detail: { role: user.role } });
    redirect("/forbidden");
  }
  return user;
}

"use server";

import { redirect } from "next/navigation";
import { createSession, getCurrentUser } from "@/lib/auth/dal";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { validateNewPassword } from "@/lib/auth/password-policy";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { activateAndLinkPortalAccess } from "@/lib/auth/portal-access";
import { ROLE_HOME } from "@/lib/rbac/roles";

export interface ChangePasswordState {
  error?: string;
}

/** Lets any signed-in user set a new password. Also clears the "temporary password" flag. */
export async function changePasswordAction(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const current = String(formData.get("currentPassword") ?? "");
  const next = String(formData.get("newPassword") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (!current) return { error: "Enter your current (temporary) password." };
  if (next !== confirm) return { error: "The two new passwords do not match." };
  const problem = validateNewPassword(next, { email: user.email, name: user.name, currentPassword: current });
  if (problem) return { error: problem };

  const record = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!record || !(await verifyPassword(current, record.passwordHash))) {
    await logAudit({ userId: user.id, action: "auth.password.change_failed" });
    return { error: "Your current password is not correct." };
  }

  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(next), mustChangePassword: false, sessionVersion: { increment: 1 } },
  });
  await createSession(user);
  await activateAndLinkPortalAccess(user.id);
  await logAudit({ userId: user.id, action: "auth.password.changed" });
  redirect(ROLE_HOME[user.role]);
}

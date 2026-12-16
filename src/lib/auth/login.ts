import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { getDummyHash, verifyPassword } from "@/lib/auth/password";
import type { Role } from "@/lib/rbac/roles";

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  password: z.string().min(1, "Enter your password.").max(200),
});

export type AuthResult =
  | { ok: true; user: { id: string; name: string; email: string; role: Role } }
  | { ok: false; error: string };

const GENERIC_ERROR = "Incorrect email or password.";

/**
 * Checks email + password and applies the lockout rule. It does NOT create the session:
 * the caller (server action or API route) does that, so this stays easy to test.
 */
export async function authenticate(email: string, password: string): Promise<AuthResult> {
  const user = await db.user.findUnique({ where: { email } });

  if (!user) {
    await verifyPassword(password, await getDummyHash());
    await logAudit({ action: "auth.login.failed", detail: { reason: "unknown_email" } });
    return { ok: false, error: GENERIC_ERROR };
  }

  if (user.status !== "ACTIVE") {
    await logAudit({ userId: user.id, action: "auth.login.blocked", detail: { status: user.status } });
    return { ok: false, error: "This account is not active. Please contact your administrator." };
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const minutes = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000));
    await logAudit({ userId: user.id, action: "auth.login.blocked", detail: { reason: "temporarily_locked" } });
    return { ok: false, error: `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` };
  }

  const valid = await verifyPassword(password, user.passwordHash);

  if (!valid) {
    const attempts = user.failedLoginCount + 1;
    const lock = attempts >= MAX_FAILED_ATTEMPTS;
    await db.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: lock ? 0 : attempts,
        lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60000) : user.lockedUntil,
      },
    });
    await logAudit({ userId: user.id, action: lock ? "auth.login.locked" : "auth.login.failed", detail: { attempts } });
    return { ok: false, error: lock ? `Too many failed attempts. Account locked for ${LOCK_MINUTES} minutes.` : GENERIC_ERROR };
  }

  await db.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  await logAudit({ userId: user.id, action: "auth.login.success" });

  return { ok: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } };
}

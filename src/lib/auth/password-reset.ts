import "server-only";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { validateNewPassword } from "@/lib/auth/password-policy";
import { hashResetToken, newResetToken, resetLinkPath, resetTokenExpiry } from "@/lib/auth/password-reset-token";
import { escapeHtml, sanitizeSubject } from "@/modules/notifications/email-template";
import { sendEmail } from "@/modules/notifications/service";

const RESEND_WAIT_MS = 60_000;

export const RESET_REQUEST_MESSAGE =
  "If that work email has an active portal account, a reset link is on its way. The link expires in 1 hour. If you do not receive it, contact your administrator.";

function appUrl(): string {
  return (process.env.APP_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
}

function resetEmail(name: string, link: string): { subject: string; text: string; html: string } {
  const first = name.trim().split(/\s+/)[0] || "there";
  const subject = sanitizeSubject("Reset your India HRMS password");
  const text = [
    `Hello ${first},`,
    "",
    "Use this link to choose a new password for the India HRMS portal. It expires in 1 hour and can be used once.",
    "",
    link,
    "",
    "If you did not ask for this, you can ignore this email. Your current password still works.",
    "",
    "SolidCAM India HRMS",
  ].join("\n");
  const html = `<p>Hello ${escapeHtml(first)},</p><p>Use this link to choose a new password for the India HRMS portal. It expires in 1 hour and can be used once.</p><p><a href="${escapeHtml(link)}">Reset your password</a></p><p>If you did not ask for this, you can ignore this email. Your current password still works.</p>`;
  return { subject, text, html };
}

async function redactResetEmail(id: string, token: string): Promise<void> {
  const row = await db.emailOutbox.findUnique({ where: { id }, select: { bodyText: true, bodyHtml: true } });
  if (!row) return;
  await db.emailOutbox.update({
    where: { id },
    data: {
      bodyText: row.bodyText.split(token).join("[reset link]"),
      bodyHtml: row.bodyHtml ? row.bodyHtml.split(token).join("[reset link]") : null,
    },
  });
}

/**
 * Creates a reset link for an active account and emails it.
 * The public reply is the same whether or not the email belongs to an account.
 * In development, the relative reset path is returned when mail was not sent, so the flow can be tested.
 */
export async function requestPasswordReset(email: string): Promise<{ devResetPath?: string }> {
  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") {
    await logAudit({ action: "auth.password.reset_ignored", detail: { reason: user ? "inactive" : "unknown_email" } });
    return {};
  }

  const recent = await db.passwordResetToken.findFirst({
    where: { userId: user.id, usedAt: null, createdAt: { gt: new Date(Date.now() - RESEND_WAIT_MS) } },
    select: { id: true },
  });
  if (recent) {
    await logAudit({ userId: user.id, action: "auth.password.reset_throttled" });
    return {};
  }

  const token = newResetToken();
  await db.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
  await db.passwordResetToken.create({
    data: { userId: user.id, tokenHash: hashResetToken(token), expiresAt: resetTokenExpiry() },
  });

  const link = `${appUrl()}${resetLinkPath(token)}`;
  const message = resetEmail(user.name, link);
  const sent = await sendEmail({ toEmail: user.email, toUserId: user.id, subject: message.subject, text: message.text, html: message.html });
  if (sent.id) await redactResetEmail(sent.id, token);
  await logAudit({ userId: user.id, action: "auth.password.reset_requested", detail: { emailStatus: sent.status } });

  if (process.env.NODE_ENV !== "production" && sent.status !== "SENT") return { devResetPath: resetLinkPath(token) };
  return {};
}

export async function readResetToken(token: string): Promise<{ userId: string; email: string; name: string } | null> {
  if (!token || token.length > 200) return null;
  const row = await db.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(token) },
    select: { usedAt: true, expiresAt: true, user: { select: { id: true, email: true, name: true, status: true } } },
  });
  if (!row || row.usedAt || row.expiresAt <= new Date() || row.user.status !== "ACTIVE") return null;
  return { userId: row.user.id, email: row.user.email, name: row.user.name };
}

export async function completePasswordReset(token: string, password: string, confirm: string): Promise<string | null> {
  if (password !== confirm) return "The two new passwords do not match.";
  const account = await readResetToken(token);
  if (!account) return "This reset link is invalid or has expired. Request a new one.";
  const problem = validateNewPassword(password, { email: account.email, name: account.name });
  if (problem) return problem;

  const tokenHash = hashResetToken(token);
  const updated = await db.$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) return false;
    await tx.passwordResetToken.updateMany({ where: { userId: account.userId, usedAt: null }, data: { usedAt: new Date() } });
    await tx.user.update({
      where: { id: account.userId },
      data: {
        passwordHash: await hashPassword(password),
        mustChangePassword: false,
        failedLoginCount: 0,
        lockedUntil: null,
        sessionVersion: { increment: 1 },
      },
    });
    return true;
  });
  if (!updated) return "This reset link is invalid or has expired. Request a new one.";
  await logAudit({ userId: account.userId, action: "auth.password.reset_completed" });
  return null;
}

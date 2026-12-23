"use server";

import { revalidatePath } from "next/cache";
import { requireModule, requireRole } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { renderEmail } from "./email-template";
import { notificationIdSchema } from "./schema";
import { deliverEmail, markAllRead, markRead, sendEmail } from "./service";
import { db } from "@/lib/db";

/** Every action starts with a guard. Reading and marking notifications is always limited to the signed-in user's own rows. */

export interface NotificationActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
}

export async function markNotificationReadAction(notificationId: string): Promise<NotificationActionResult> {
  const user = await requireModule("notifications");
  const id = notificationIdSchema.safeParse(notificationId);
  if (!id.success) return { error: "Unknown notification." };
  await markRead(user.id, id.data);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function markAllNotificationsReadAction(): Promise<NotificationActionResult> {
  const user = await requireModule("notifications");
  const count = await markAllRead(user.id);
  revalidatePath("/", "layout");
  return { ok: true, message: count === 0 ? "You have no unread notifications." : `Marked ${count} notification${count === 1 ? "" : "s"} as read.` };
}

/** Admin only: sends a test email to the Admin's own address so SMTP settings can be checked. */
export async function sendTestEmailAction(): Promise<NotificationActionResult> {
  const admin = await requireRole("ADMIN", "SUPER_ADMIN");
  const rendered = renderEmail({
    title: "Test email from SolidCAM India HRMS",
    body: "This is a test message sent from the Email outbox page.\n\nIf you can read this, the portal can send email.",
    linkPath: "/modules/notifications/outbox",
    linkLabel: "Open the email outbox",
    appUrl: process.env.APP_URL?.trim() || "http://localhost:3000",
    recipientName: admin.name,
  });
  const result = await sendEmail({ toEmail: admin.email, toUserId: admin.id, subject: rendered.subject, text: rendered.text, html: rendered.html });
  await logAudit({ userId: admin.id, action: "email.test_sent", entity: "email", entityId: result.id ?? undefined, detail: { status: result.status } });
  revalidatePath("/modules/notifications/outbox");
  if (result.status === "SENT") return { ok: true, message: `Test email sent to ${admin.email}.` };
  if (result.status === "SKIPPED") return { ok: true, message: "Email is not set up on this server yet, so the test was recorded as skipped. Set the SMTP_* settings to send real email." };
  return { error: `The test email could not be sent${result.error ? `: ${result.error}` : "."}` };
}

/** Admin only: tries a failed email again. */
export async function retryEmailAction(emailId: string): Promise<NotificationActionResult> {
  const admin = await requireRole("ADMIN", "SUPER_ADMIN");
  const id = notificationIdSchema.safeParse(emailId);
  if (!id.success) return { error: "Unknown email." };
  const row = await db.emailOutbox.findUnique({ where: { id: id.data }, select: { status: true } });
  if (!row) return { error: "This email no longer exists." };
  if (row.status === "SENT") return { error: "This email was already sent." };
  const result = await deliverEmail(id.data, { includeSkipped: true });
  await logAudit({ userId: admin.id, action: "email.retried", entity: "email", entityId: id.data, detail: { status: result.status } });
  revalidatePath("/modules/notifications/outbox");
  return result.status === "SENT" ? { ok: true, message: "The email was sent." } : result.status === "SKIPPED" ? { ok: true, message: "Email is not set up on this server, so it stays skipped." } : { error: `The email still could not be sent${result.error ? `: ${result.error}` : "."}` };
}

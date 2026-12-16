import "server-only";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import type { EmailStatus } from "@/generated/prisma/client";
import { renderEmail } from "./email-template";
import { OUTBOX_PAGE_SIZE, NOTIFICATIONS_PAGE_SIZE, pageCount, type NotificationFilters, type OutboxFilters } from "./filters";
import { sanitizeLinkPath } from "./links";
import { notifyInputSchema, type NotifyInput } from "./schema";
import { readSmtpConfig, safeErrorMessage } from "./smtp-config";

/**
 * NOTIFICATIONS & EMAIL ENGINE (server only). Other modules call:
 *
 *   await notify({ userId, type: "leave.approved", title: "...", body: "...", linkPath: "/modules/leave", email: true });
 *   await sendEmail({ toEmail, subject, text });
 *
 * Both are safe to call from any request: they catch their own errors and never throw, so an unreachable
 * mail server or a bad link can never break leave, attendance or approvals. See docs/ENGINES.md.
 */

function appUrl(): string {
  return process.env.APP_URL?.trim() || "http://localhost:3000";
}

/** Runs after the response has been sent when inside a request, otherwise straight away (scripts, tests). */
function runAfterResponse(task: () => Promise<unknown>): void {
  const safe = async () => {
    try {
      await task();
    } catch (error) {
      console.error("[notifications] background task failed:", safeErrorMessage(error));
    }
  };
  try {
    after(safe);
  } catch {
    void safe();
  }
}

// ------------------------------------------------------------------ email

export interface SendEmailInput {
  toEmail: string;
  toUserId?: string | null;
  subject: string;
  text: string;
  html?: string | null;
}

export interface SendEmailResult {
  id: string | null;
  status: EmailStatus | "ERROR";
  error?: string;
}

const emailAddress = z.email().max(254);

async function queueEmail(input: SendEmailInput): Promise<string | null> {
  const to = emailAddress.safeParse(input.toEmail.trim());
  const row = await db.emailOutbox.create({
    data: {
      toUserId: input.toUserId ?? null,
      toEmail: input.toEmail.trim().slice(0, 254),
      subject: input.subject.replace(/[\r\n]+/g, " ").slice(0, 200),
      bodyText: input.text,
      bodyHtml: input.html ?? null,
      status: to.success ? "QUEUED" : "SKIPPED",
      lastError: to.success ? null : "Not a valid email address.",
    },
    select: { id: true },
  });
  return row.id;
}

/** Sends one queued email (or retries a failed one) and records the outcome. Never throws. */
export async function deliverEmail(id: string, options: { includeSkipped?: boolean } = {}): Promise<SendEmailResult> {
  try {
    const row = await db.emailOutbox.findUnique({ where: { id } });
    if (!row) return { id, status: "ERROR", error: "Email not found." };
    if (row.status === "SENT" || (row.status === "SKIPPED" && !options.includeSkipped)) return { id, status: row.status, ...(row.lastError ? { error: row.lastError } : {}) };

    // Claim the row: if two workers race, only the one that bumps `attempts` from the value it read continues.
    const claimed = await db.emailOutbox.updateMany({ where: { id, attempts: row.attempts, status: { in: options.includeSkipped ? ["QUEUED", "FAILED", "SKIPPED"] : ["QUEUED", "FAILED"] } }, data: { attempts: { increment: 1 } } });
    if (claimed.count !== 1) return { id, status: row.status };

    const config = readSmtpConfig(process.env);
    if (!config) {
      if (process.env.NODE_ENV !== "production") console.info(`[email] SMTP is not configured, recorded as SKIPPED: to=${row.toEmail} subject="${row.subject}"`);
      await db.emailOutbox.update({ where: { id }, data: { status: "SKIPPED", lastError: "SMTP is not configured on this server." } });
      return { id, status: "SKIPPED", error: "SMTP is not configured on this server." };
    }

    try {
      const nodemailer = await import("nodemailer");
      const transport = nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        ...(config.user ? { auth: { user: config.user, pass: config.password ?? "" } } : {}),
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      });
      await transport.sendMail({ from: config.from, to: row.toEmail, subject: row.subject, text: row.bodyText, ...(row.bodyHtml ? { html: row.bodyHtml } : {}) });
      await db.emailOutbox.update({ where: { id }, data: { status: "SENT", sentAt: new Date(), lastError: null } });
      return { id, status: "SENT" };
    } catch (error) {
      const message = safeErrorMessage(error, [config.password, config.user]);
      await db.emailOutbox.update({ where: { id }, data: { status: "FAILED", lastError: message } });
      console.error("[email] send failed:", message);
      return { id, status: "FAILED", error: message };
    }
  } catch (error) {
    const message = safeErrorMessage(error);
    console.error("[email] delivery error:", message);
    return { id, status: "ERROR", error: message };
  }
}

/**
 * Records an email in the outbox and sends it now (waiting for the mail server). Use this for one-off messages
 * where the caller wants to know the outcome. Never throws.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  try {
    const id = await queueEmail(input);
    if (!id) return { id: null, status: "ERROR", error: "Could not queue the email." };
    return await deliverEmail(id);
  } catch (error) {
    const message = safeErrorMessage(error);
    console.error("[email] could not record email:", message);
    return { id: null, status: "ERROR", error: message };
  }
}

// ------------------------------------------------------------------ notify

export interface NotifyResult {
  notified: number;
  emailsQueued: number;
}

/**
 * Creates an in-portal notification for one or more users and, with `email: true`, an email as well.
 * Emails are sent after the response, so a slow mail server never slows the page. Never throws.
 */
export async function notify(input: NotifyInput): Promise<NotifyResult> {
  try {
    const parsed = notifyInputSchema.safeParse(input);
    if (!parsed.success) {
      console.error("[notify] rejected invalid input:", parsed.error.issues[0]?.message);
      return { notified: 0, emailsQueued: 0 };
    }
    const { type, title, body, email } = parsed.data;
    const ids = [...new Set(parsed.data.userIds ?? (parsed.data.userId ? [parsed.data.userId] : []))];
    if (ids.length === 0) return { notified: 0, emailsQueued: 0 };

    const linkPath = sanitizeLinkPath(parsed.data.linkPath ?? null);
    if (parsed.data.linkPath && !linkPath) console.warn(`[notify] dropped a link that is not an internal portal path (type ${type}).`);

    const users = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true, status: true } });
    if (users.length === 0) return { notified: 0, emailsQueued: 0 };

    await db.notification.createMany({ data: users.map((u) => ({ userId: u.id, type, title, body, linkPath })) });

    let emailsQueued = 0;
    if (email) {
      const emailIds: string[] = [];
      for (const user of users.filter((u) => u.status === "ACTIVE")) {
        const rendered = renderEmail({ title, body, linkPath, appUrl: appUrl(), recipientName: user.name });
        try {
          const id = await queueEmail({ toEmail: user.email, toUserId: user.id, subject: rendered.subject, text: rendered.text, html: rendered.html });
          if (id) emailIds.push(id);
        } catch (error) {
          console.error("[notify] could not queue email:", safeErrorMessage(error));
        }
      }
      emailsQueued = emailIds.length;
      if (emailIds.length) {
        runAfterResponse(async () => {
          for (const id of emailIds) await deliverEmail(id);
        });
      }
    }
    return { notified: users.length, emailsQueued };
  } catch (error) {
    console.error("[notify] failed:", safeErrorMessage(error));
    return { notified: 0, emailsQueued: 0 };
  }
}

// ------------------------------------------------------------------ reading and marking read (always scoped to one user)

const NOTIFICATION_SELECT = { id: true, type: true, title: true, body: true, linkPath: true, readAt: true, createdAt: true } as const;

export async function countUnread(userId: string): Promise<number> {
  return db.notification.count({ where: { userId, readAt: null } });
}

export async function latestNotifications(userId: string, limit = 5) {
  return db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: Math.min(Math.max(limit, 1), 50), select: NOTIFICATION_SELECT });
}

export async function listNotifications(userId: string, filters: NotificationFilters) {
  const where = { userId, ...(filters.view === "unread" ? { readAt: null } : {}) };
  const [total, unread] = await Promise.all([db.notification.count({ where }), countUnread(userId)]);
  const pages = pageCount(total, NOTIFICATIONS_PAGE_SIZE);
  const page = Math.min(filters.page, pages);
  const rows = await db.notification.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * NOTIFICATIONS_PAGE_SIZE,
    take: NOTIFICATIONS_PAGE_SIZE,
    select: NOTIFICATION_SELECT,
  });
  return { rows, total, unread, pages, page };
}

/** Marks one of the user's own notifications read. Someone else's id simply matches nothing. */
export async function markRead(userId: string, notificationId: string): Promise<boolean> {
  const result = await db.notification.updateMany({ where: { id: notificationId, userId, readAt: null }, data: { readAt: new Date() } });
  return result.count > 0;
}

export async function markAllRead(userId: string): Promise<number> {
  const result = await db.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
  return result.count;
}

// ------------------------------------------------------------------ outbox (Admin)

export async function listOutbox(filters: OutboxFilters) {
  const where = filters.status ? { status: filters.status } : {};
  const total = await db.emailOutbox.count({ where });
  const pages = pageCount(total, OUTBOX_PAGE_SIZE);
  const page = Math.min(filters.page, pages);
  const [rows, grouped] = await Promise.all([
    db.emailOutbox.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * OUTBOX_PAGE_SIZE,
      take: OUTBOX_PAGE_SIZE,
      select: { id: true, toEmail: true, toUser: { select: { name: true } }, subject: true, status: true, attempts: true, lastError: true, createdAt: true, sentAt: true },
    }),
    db.emailOutbox.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const counts: Record<EmailStatus, number> = { QUEUED: 0, SENT: 0, FAILED: 0, SKIPPED: 0 };
  for (const g of grouped) counts[g.status] = g._count._all;
  return { rows, total, pages, page, counts };
}

export function isEmailConfigured(): boolean {
  return readSmtpConfig(process.env) !== null;
}

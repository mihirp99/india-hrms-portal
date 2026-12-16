import "server-only";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export interface AuditInput {
  userId?: string | null;
  /** Short dotted name, e.g. "auth.login.success", "access.denied". */
  action: string;
  entity?: string;
  entityId?: string;
  detail?: Prisma.InputJsonValue;
}

async function writeAudit(input: AuditInput): Promise<void> {
  let ip: string | undefined;
  let userAgent: string | undefined;
  try {
    const h = await headers();
    ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? undefined;
    userAgent = h.get("user-agent")?.slice(0, 300) ?? undefined;
  } catch {
    // not inside a request (e.g. a script) - fine
  }
  await db.auditLog.create({
    data: {
      userId: input.userId ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId,
      detail: input.detail,
      ip,
      userAgent,
    },
  });
}

/**
 * Writes one audit row. It must never break the request that triggered it,
 * so failures are logged and swallowed. Never put passwords or tokens in `detail`.
 */
export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await writeAudit(input);
  } catch (error) {
    console.error("[audit] failed to write audit log:", error);
  }
}

/**
 * Like logAudit, but THROWS when the row cannot be written. Use it when an action must not happen unless it is
 * recorded (for example revealing a sensitive value): write the audit row first, and only continue when it succeeds.
 */
export async function logAuditStrict(input: AuditInput): Promise<void> {
  await writeAudit(input);
}

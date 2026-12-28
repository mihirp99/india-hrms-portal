"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { notify } from "@/modules/notifications/service";
import { canManageTickets, canSeeTicket } from "./rules";
import { closeTicketSchema, ticketLabel, ticketSchema } from "./schema";

export interface TicketActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
  ticketId?: string;
}

const PAGE = "/modules/support-tickets";

export async function raiseTicketAction(_prev: TicketActionResult, formData: FormData): Promise<TicketActionResult> {
  const user = await requireModule("support-tickets");
  const parsed = ticketSchema.safeParse({
    kind: formData.get("kind"),
    title: formData.get("title"),
    details: formData.get("details"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the ticket and try again." };

  const ticket = await db.supportTicket.create({
    data: { kind: parsed.data.kind, title: parsed.data.title, details: parsed.data.details, createdById: user.id },
    select: { id: true, ticketNo: true, title: true },
  });
  await logAudit({ userId: user.id, action: "support_ticket.raised", entity: "support_ticket", entityId: ticket.id, detail: { ticketNo: ticket.ticketNo, kind: parsed.data.kind } });

  const itAdmins = await db.user.findMany({ where: { role: "IT_ADMIN", status: "ACTIVE" }, select: { id: true } });
  await notify({
    userIds: itAdmins.map((row) => row.id),
    type: "support_ticket.raised",
    title: `${ticketLabel(ticket.ticketNo)}: ${ticket.title}`,
    body: `${user.name} raised a support ticket.`,
    linkPath: `${PAGE}/${ticket.id}`,
  });

  revalidatePath(PAGE);
  return { ok: true, message: `${ticketLabel(ticket.ticketNo)} was raised.`, ticketId: ticket.id };
}

export async function closeTicketAction(_prev: TicketActionResult, formData: FormData): Promise<TicketActionResult> {
  const user = await requireModule("support-tickets");
  if (!canManageTickets(user.role)) return { error: "Only Technical Admin (IT) can close a support ticket." };

  const parsed = closeTicketSchema.safeParse({ ticketId: formData.get("ticketId"), note: formData.get("note") || undefined });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the closing note and try again." };

  const ticket = await db.supportTicket.findUnique({
    where: { id: parsed.data.ticketId },
    select: { id: true, ticketNo: true, title: true, status: true, createdById: true },
  });
  if (!ticket || !canSeeTicket({ role: user.role, viewerId: user.id, createdById: ticket.createdById })) return { error: "This ticket is not available." };
  if (ticket.status === "CLOSED") return { error: "This ticket is already closed." };

  await db.supportTicket.update({
    where: { id: ticket.id },
    data: { status: "CLOSED", closedById: user.id, closedAt: new Date(), closeNote: parsed.data.note ?? null },
  });
  await logAudit({ userId: user.id, action: "support_ticket.closed", entity: "support_ticket", entityId: ticket.id, detail: { ticketNo: ticket.ticketNo } });
  await notify({
    userId: ticket.createdById,
    type: "support_ticket.closed",
    title: `${ticketLabel(ticket.ticketNo)} was closed`,
    body: parsed.data.note ? `${ticket.title}. ${parsed.data.note}` : `${ticket.title} has been closed.`,
    linkPath: `${PAGE}/${ticket.id}`,
  });
  revalidatePath(PAGE);
  revalidatePath(`${PAGE}/${ticket.id}`);
  return { ok: true, message: `${ticketLabel(ticket.ticketNo)} was closed.` };
}

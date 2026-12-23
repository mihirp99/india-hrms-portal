import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/dal";
import { canManageTickets } from "./rules";

export async function listTickets(user: CurrentUser) {
  return db.supportTicket.findMany({
    where: canManageTickets(user.role) ? {} : { createdById: user.id },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
    select: {
      id: true,
      ticketNo: true,
      kind: true,
      title: true,
      status: true,
      createdAt: true,
      createdBy: { select: { name: true, email: true } },
    },
  });
}

export async function getTicket(id: string) {
  return db.supportTicket.findUnique({
    where: { id },
    select: {
      id: true,
      ticketNo: true,
      kind: true,
      title: true,
      details: true,
      status: true,
      closeNote: true,
      closedAt: true,
      createdAt: true,
      createdById: true,
      createdBy: { select: { name: true, email: true } },
      closedBy: { select: { name: true } },
    },
  });
}

export async function countOpenTickets(): Promise<number> {
  return db.supportTicket.count({ where: { status: "OPEN" } });
}

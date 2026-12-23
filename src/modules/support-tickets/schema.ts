import { z } from "zod";

export const TICKET_KINDS = ["REQUEST", "PROBLEM"] as const;
export type TicketKind = (typeof TICKET_KINDS)[number];

export const TICKET_KIND_LABELS: Record<TicketKind, string> = {
  REQUEST: "Request",
  PROBLEM: "Problem",
};

export const ticketSchema = z.object({
  kind: z.enum(TICKET_KINDS, "Choose whether this is a request or a problem."),
  title: z.string().trim().min(4, "Enter a short title.").max(120, "The title is too long."),
  details: z.string().trim().min(10, "Describe the request or problem in a little more detail.").max(2000, "The description is too long."),
});

export const closeTicketSchema = z.object({
  ticketId: z.uuid("Unknown ticket."),
  note: z.string().trim().max(500, "The closing note is too long.").optional(),
});

export function ticketLabel(ticketNo: number): string {
  return `TKT-${String(ticketNo).padStart(4, "0")}`;
}

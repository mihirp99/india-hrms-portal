import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { formatDateTimeIST } from "@/lib/format";
import { canOpenModule } from "@/modules/registry";
import { getTicket } from "@/modules/support-tickets/queries";
import { canManageTickets, canSeeTicket } from "@/modules/support-tickets/rules";
import { TICKET_KIND_LABELS, ticketLabel } from "@/modules/support-tickets/schema";
import CompanyPoliciesTabs from "../../CompanyPoliciesTabs";
import CloseTicketForm from "../CloseTicketForm";

export const metadata: Metadata = { title: "Support ticket" };

export default async function SupportTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule("support-tickets");
  const { id } = await params;
  const ticket = await getTicket(id);
  if (!ticket || !canSeeTicket({ role: user.role, viewerId: user.id, createdById: ticket.createdById })) notFound();
  const showCompanyTabs = canOpenModule(user.role, "policies", user.assignedModules) || canOpenModule(user.role, "directory", user.assignedModules);

  return (
    <Stack spacing={3}>
      {showCompanyTabs && <CompanyPoliciesTabs />}
      <Box>
        <LinkButton href="/modules/support-tickets" size="small" color="secondary">
          All tickets
        </LinkButton>
        <Typography variant="h4" component="h1" sx={{ mt: 1 }}>
          {ticketLabel(ticket.ticketNo)}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: "wrap" }}>
          <Chip size="small" label={TICKET_KIND_LABELS[ticket.kind]} />
          <Chip size="small" color={ticket.status === "OPEN" ? "warning" : "success"} variant="outlined" label={ticket.status === "OPEN" ? "Open" : "Closed"} />
        </Stack>
      </Box>
      <Paper variant="outlined" sx={{ p: 2.5 }}>
        <Typography variant="h6" component="h2">
          {ticket.title}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          Raised by {ticket.createdBy.name} · {formatDateTimeIST(ticket.createdAt)}
        </Typography>
        <Typography sx={{ mt: 2, whiteSpace: "pre-wrap" }}>{ticket.details}</Typography>
        {ticket.status === "CLOSED" && (
          <Typography sx={{ mt: 2 }}>
            Closed{ticket.closedBy ? ` by ${ticket.closedBy.name}` : ""}
            {ticket.closedAt ? ` · ${formatDateTimeIST(ticket.closedAt)}` : ""}
            {ticket.closeNote ? `. ${ticket.closeNote}` : "."}
          </Typography>
        )}
      </Paper>
      {canManageTickets(user.role) && ticket.status === "OPEN" && (
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
            Close this ticket
          </Typography>
          <CloseTicketForm ticketId={ticket.id} />
        </Paper>
      )}
    </Stack>
  );
}

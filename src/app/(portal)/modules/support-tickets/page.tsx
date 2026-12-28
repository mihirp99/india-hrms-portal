import type { Metadata } from "next";
import Link from "next/link";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { requireModule } from "@/lib/auth/dal";
import { formatDateTimeIST } from "@/lib/format";
import { canOpenModule } from "@/modules/registry";
import { listTickets } from "@/modules/support-tickets/queries";
import { canManageTickets } from "@/modules/support-tickets/rules";
import { TICKET_KIND_LABELS, ticketLabel } from "@/modules/support-tickets/schema";
import CompanyPoliciesTabs from "../CompanyPoliciesTabs";
import RaiseTicketButton from "./RaiseTicketButton";

export const metadata: Metadata = { title: "Support tickets" };

export default async function SupportTicketsPage() {
  const user = await requireModule("support-tickets");
  const tickets = await listTickets(user);
  const manage = canManageTickets(user.role);
  const showCompanyTabs = canOpenModule(user.role, "policies", user.assignedModules) || canOpenModule(user.role, "directory", user.assignedModules);

  return (
    <Stack spacing={3}>
      {showCompanyTabs && <CompanyPoliciesTabs />}
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, justifyContent: "space-between", alignItems: "flex-start" }}>
        <Box>
          <Typography variant="h4" component="h1">
            Support tickets
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 680 }}>
            {manage ? "Every request and problem raised on the portal. Close a ticket when it is solved." : "Raise a request or a problem. You can follow the tickets you raised. Technical Admin (IT) closes them."}
          </Typography>
        </Box>
        <RaiseTicketButton />
      </Box>

      {tickets.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>No support tickets yet.</Typography>
          <Typography variant="body2" color="text.secondary">
            Raise a ticket if you need something from IT or something on the portal is not working.
          </Typography>
        </Paper>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Support tickets">
            <TableHead>
              <TableRow>
                <TableCell>Ticket</TableCell>
                <TableCell>Type</TableCell>
                {manage && <TableCell>Raised by</TableCell>}
                <TableCell>Status</TableCell>
                <TableCell>Raised</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {tickets.map((ticket) => (
                <TableRow key={ticket.id} hover>
                  <TableCell>
                    <Link href={`/modules/support-tickets/${ticket.id}`} style={{ fontWeight: 700, color: "inherit", textDecoration: "none" }}>
                      {ticketLabel(ticket.ticketNo)} · {ticket.title}
                    </Link>
                  </TableCell>
                  <TableCell>{TICKET_KIND_LABELS[ticket.kind]}</TableCell>
                  {manage && <TableCell>{ticket.createdBy.name}</TableCell>}
                  <TableCell>
                    <Chip size="small" color={ticket.status === "OPEN" ? "warning" : "success"} variant="outlined" label={ticket.status === "OPEN" ? "Open" : "Closed"} />
                  </TableCell>
                  <TableCell>{formatDateTimeIST(ticket.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Stack>
  );
}

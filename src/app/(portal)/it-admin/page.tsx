import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireRole } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { countOpenTickets } from "@/modules/support-tickets/queries";

export const metadata: Metadata = { title: "Technical Admin (IT) dashboard" };

export default async function ItAdminDashboardPage() {
  await requireRole("IT_ADMIN");
  const now = new Date();
  const [openTickets, lockedSignIns] = await Promise.all([
    countOpenTickets(),
    db.user.count({ where: { status: "ACTIVE", lockedUntil: { gt: now } } }),
  ]);

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Technical Admin (IT)
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 680 }}>
          Manage user accounts and company settings, and close support tickets. Employee records are not available to this role.
        </Typography>
      </Box>
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography color="text.secondary">Open tickets</Typography>
          <Typography variant="h3" sx={{ my: 1 }}>
            {openTickets}
          </Typography>
          <LinkButton href="/modules/support-tickets" size="small">
            Open the queue
          </LinkButton>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography color="text.secondary">Sign-in locks</Typography>
          <Typography variant="h3" sx={{ my: 1 }}>
            {lockedSignIns}
          </Typography>
          <LinkButton href="/modules/users" size="small">
            User access
          </LinkButton>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2.5 }}>
          <Typography color="text.secondary">Company settings</Typography>
          <Typography variant="body2" sx={{ my: 1 }}>
            Update the company profile and logo.
          </Typography>
          <LinkButton href="/modules/settings" size="small">
            Open settings
          </LinkButton>
        </Paper>
      </Box>
    </Stack>
  );
}

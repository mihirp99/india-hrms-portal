import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireRole } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { countOpenTickets } from "@/modules/support-tickets/queries";

export const metadata: Metadata = { title: "IT Admin dashboard" };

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
          IT Admin
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 680 }}>
          Help people who cannot sign in, and close support tickets. PAN and Aadhaar stay masked on this role.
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
      </Box>
    </Stack>
  );
}

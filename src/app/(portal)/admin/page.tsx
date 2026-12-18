import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import InfoCards from "@/components/InfoCards";
import RoleDashboard from "@/components/RoleDashboard";
import { requireRole } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { ROLE_LABELS } from "@/lib/rbac/roles";

export const metadata: Metadata = { title: "Admin dashboard" };

const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default async function AdminDashboardPage() {
  const user = await requireRole("ADMIN");
  const users = await db.user.findMany({
    select: { id: true, name: true, email: true, role: true, status: true, lastLoginAt: true },
    orderBy: { createdAt: "asc" },
  });

  return (
    <RoleDashboard
      user={user}
      extra={
        <>
          <InfoCards
            heading="What Admin controls"
            cards={[
              { title: "Users & roles", text: "Create accounts, assign Admin / HR / Finance / Staff, reset passwords, lock or deactivate people. Open User & access management in the menu." },
              { title: "Audit trail", text: "Every sign-in, failed sign-in, denied access and account change is recorded. Open Audit trail in the menu to search it." },
              { title: "Company settings", text: "Company profile and logo. Open Company settings in the menu." },
            ]}
          />
          <Box>
            <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
              Portal users ({users.length})
            </Typography>
            <TableContainer component={Paper} variant="outlined">
              <Table size="small" aria-label="Portal users">
                <TableHead>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell>Email</TableCell>
                    <TableCell>Role</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Last sign-in (IST)</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id} hover>
                      <TableCell>{u.name}</TableCell>
                      <TableCell>{u.email}</TableCell>
                      <TableCell>
                        <Chip size="small" label={ROLE_LABELS[u.role]} />
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={u.status.toLowerCase()} color={u.status === "ACTIVE" ? "success" : "default"} variant="outlined" />
                      </TableCell>
                      <TableCell>{u.lastLoginAt ? dateFormat.format(u.lastLoginAt) : "Never"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        </>
      }
    />
  );
}

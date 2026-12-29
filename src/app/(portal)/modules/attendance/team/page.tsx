import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Alert from "@mui/material/Alert";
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
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { canManageAttendance, istToday } from "@/modules/attendance/rules";
import { canOpenTeamAttendance, requireLinkedEmployee, teamToday } from "@/modules/attendance/queries";
import AttendanceTabs from "../AttendanceTabs";

export const metadata: Metadata = { title: "Team attendance" };

export default async function AttendanceTeamPage() {
  const user = await requireModule("attendance");
  const showTeam = await canOpenTeamAttendance(user);
  if (!showTeam) redirect("/forbidden");
  const canManage = canManageAttendance(user.role);
  const me = await requireLinkedEmployee(user.id);
  const rows = await teamToday(me?.id ?? null, canManage);
  const today = istToday();

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Team today
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
          {canManage
            ? `Everyone who is active today (${today}). Status uses check-ins already recorded, plus leave, holidays and weekly offs.`
            : `Your direct reports for ${today}. Ask HR if someone is missing from this list.`}
        </Typography>
      </Box>

      <AttendanceTabs active="team" showTeam={showTeam} />

      {!canManage && !me ? (
        <Alert severity="warning">Your login is not linked to an employee record, so the portal cannot find your team.</Alert>
      ) : rows.length === 0 ? (
        <Alert severity="info">{canManage ? "No active employees yet." : "You have no direct reports, or none are active."}</Alert>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Employee</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Check in</TableCell>
                <TableCell align="right">Worked</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.employeeId} hover>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {r.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {r.code}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip size="small" label={r.statusLabel} variant="outlined" />
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{r.checkInAt ?? "—"}</TableCell>
                  <TableCell align="right">{r.workedLabel}</TableCell>
                  <TableCell align="right">
                    <LinkButton href={`/modules/attendance/history?employee=${r.employeeId}`} size="small" variant="text" aria-label={`Attendance history for ${r.name}`}>
                      History
                    </LinkButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Stack>
  );
}

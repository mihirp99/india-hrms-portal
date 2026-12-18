import type { Metadata } from "next";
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
import { canManageAttendance, cycleContaining, formatMinutes, istToday } from "@/modules/attendance/rules";
import { listMyDays, requireLinkedEmployee } from "@/modules/attendance/queries";
import AttendanceTabs from "../AttendanceTabs";

export const metadata: Metadata = { title: "My attendance history" };

export default async function AttendanceHistoryPage() {
  const user = await requireModule("attendance");
  const canManage = canManageAttendance(user.role);
  const employee = await requireLinkedEmployee(user.id);
  const cycle = cycleContaining(istToday());

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          My attendance history
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
          Days in the current attendance cycle ({cycle.label}). Weekly offs and holidays are marked even when you did not punch.
        </Typography>
      </Box>

      <AttendanceTabs active="history" canManage={canManage} />

      {!employee ? (
        <Alert severity="warning">
          Your login is not linked to an employee record.{" "}
          <LinkButton href="/modules/employees" size="small" variant="text">
            Open Employee master
          </LinkButton>
        </Alert>
      ) : (
        <HistoryTable days={await listMyDays(employee.id, cycle.start, cycle.end)} />
      )}
    </Stack>
  );
}

function HistoryTable({
  days,
}: {
  days: Awaited<ReturnType<typeof listMyDays>>;
}) {
  if (days.length === 0) {
    return <Alert severity="info">No days in this cycle yet.</Alert>;
  }

  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Date</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Check in</TableCell>
            <TableCell>Check out</TableCell>
            <TableCell align="right">Worked</TableCell>
            <TableCell align="right">Deficit</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {days.map((d) => (
            <TableRow key={d.date} hover>
              <TableCell sx={{ whiteSpace: "nowrap" }}>
                {d.date}
                {d.holidayName ? (
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                    {d.holidayName}
                  </Typography>
                ) : null}
              </TableCell>
              <TableCell>
                <Chip size="small" label={d.statusLabel} variant="outlined" />
              </TableCell>
              <TableCell sx={{ whiteSpace: "nowrap" }}>{d.checkInAt ?? "—"}</TableCell>
              <TableCell sx={{ whiteSpace: "nowrap" }}>{d.checkOutAt ?? "—"}</TableCell>
              <TableCell align="right">{d.workedLabel}</TableCell>
              <TableCell align="right">{d.deficitMinutes > 0 ? formatMinutes(d.deficitMinutes) : "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

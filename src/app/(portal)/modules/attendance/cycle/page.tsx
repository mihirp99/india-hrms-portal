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
import { notFound } from "next/navigation";
import { requireModule } from "@/lib/auth/dal";
import { canManageAttendance, cyclesBackFrom, istToday, leaveDaysFromDeficitMinutes } from "@/modules/attendance/rules";
import { cycleSummary, listEmployeesForAttendance } from "@/modules/attendance/queries";
import AttendanceTabs from "../AttendanceTabs";
import { ScheduleSelect, SettleButton } from "../CycleActions";

export const metadata: Metadata = { title: "Attendance cycle settlement" };

export default async function AttendanceCyclePage({
  searchParams,
}: {
  searchParams: Promise<{ cycle?: string | string[] }>;
}) {
  const user = await requireModule("attendance");
  if (!canManageAttendance(user.role)) notFound();

  const params = await searchParams;
  const cycles = cyclesBackFrom(istToday(), 4);
  const requested = Array.isArray(params.cycle) ? params.cycle[0] : params.cycle;
  const cycle = cycles.find((c) => c.key === requested) ?? cycles[1] ?? cycles[0]!;
  const cycleEnded = istToday() > cycle.end;
  const people = await listEmployeesForAttendance();

  const rows = await Promise.all(
    people.map(async (p) => {
      const summary = await cycleSummary(p.id, cycle.key);
      return { ...p, summary };
    }),
  );

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Cycle settlement
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 760 }}>
          Attendance cycles run from the 25th to the 24th. For rotational staff, hour deficits convert to Annual Leave after the cycle ends (8 hours → 1 day, 4 hours → 0.5). Standard / flexible staff are not charged hour deficits here.
        </Typography>
      </Box>

      <AttendanceTabs active="cycle" canManage />

      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
        {cycles.map((c) => (
          <Chip
            key={c.key}
            component="a"
            href={`/modules/attendance/cycle?cycle=${encodeURIComponent(c.key)}`}
            clickable
            color={c.key === cycle.key ? "primary" : "default"}
            variant={c.key === cycle.key ? "filled" : "outlined"}
            label={c.label}
          />
        ))}
      </Stack>

      {!cycleEnded && (
        <Alert severity="info">
          This cycle ends on {cycle.end}. You can set schedules now; settlement is available after that date.
        </Alert>
      )}

      {rows.length === 0 ? (
        <Alert severity="info">No active employees yet.</Alert>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Employee</TableCell>
                <TableCell>Schedule</TableCell>
                <TableCell align="right">Deficit</TableCell>
                <TableCell align="right">AL charge</TableCell>
                <TableCell>Settlement</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => {
                const charge = leaveDaysFromDeficitMinutes(r.summary.deficitMinutes);
                return (
                  <TableRow key={r.id} hover>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {r.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {r.code}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <ScheduleSelect employeeId={r.id} scheduleKind={r.scheduleKind} />
                    </TableCell>
                    <TableCell align="right">{r.scheduleKind === "ROTATIONAL" ? r.summary.deficitLabel : "—"}</TableCell>
                    <TableCell align="right">
                      {r.scheduleKind === "ROTATIONAL" ? (r.summary.settled ? `${r.summary.settledDays}` : `${charge}`) : "—"}
                    </TableCell>
                    <TableCell>
                      {r.scheduleKind !== "ROTATIONAL" ? (
                        <Typography variant="body2" color="text.secondary">
                          Not applicable
                        </Typography>
                      ) : r.summary.settled ? (
                        <Chip size="small" color="success" label={`Settled (${r.summary.settledDays} AL)`} />
                      ) : (
                        <SettleButton employeeId={r.id} cycleKey={cycle.key} disabled={!cycleEnded} />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Stack>
  );
}

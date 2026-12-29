import type { Metadata } from "next";
import { notFound } from "next/navigation";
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
import { canOpenTeamAttendance, listMyDays, requireLinkedEmployee } from "@/modules/attendance/queries";
import { isDirectReportOf, listEmployeeBriefs } from "@/modules/employees/queries";
import { fullName } from "@/modules/employees/rules";
import { idSchema } from "@/modules/employees/schema";
import AttendanceTabs from "../AttendanceTabs";

export const metadata: Metadata = { title: "My attendance history" };

export default async function AttendanceHistoryPage({ searchParams }: PageProps<"/modules/attendance/history">) {
  const user = await requireModule("attendance");
  const showTeam = await canOpenTeamAttendance(user);
  const canManage = canManageAttendance(user.role);
  const { employee: requested } = await searchParams;
  // HR may open anyone's history and a reporting manager their direct reports'. Everyone else sees only their own.
  let member: { id: string; name: string } | null = null;
  if (requested !== undefined) {
    const parsed = idSchema.safeParse(requested);
    if (!parsed.success || (!canManage && !(await isDirectReportOf(user, parsed.data)))) notFound();
    const [brief] = await listEmployeeBriefs([parsed.data]);
    if (!brief) notFound();
    member = { id: brief.id, name: fullName(brief) };
  }
  const employee = member ?? (await requireLinkedEmployee(user.id));
  const cycle = cycleContaining(istToday());

  return (
    <Stack spacing={3}>
      <Box>
        {member && (
          <LinkButton href="/modules/attendance/team" variant="text" color="secondary" size="small" sx={{ ml: -1, mb: 1 }}>
            &larr; Back to team
          </LinkButton>
        )}
        <Typography variant="h4" component="h1" sx={{ overflowWrap: "anywhere" }}>
          {member ? `Attendance history: ${member.name}` : "My attendance history"}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
          Days in the current attendance cycle ({cycle.label}). Weekly offs and holidays are marked even when {member ? "there was no punch" : "you did not punch"}.
        </Typography>
      </Box>

      <AttendanceTabs active={member ? "team" : "history"} showTeam={showTeam} />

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

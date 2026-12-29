import type { Metadata } from "next";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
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
import { canOpenModule } from "@/modules/registry";
import { listPendingFor } from "@/modules/approvals/service";
import { canOpenTeamAttendance } from "@/modules/attendance/queries";
import { istToday } from "@/modules/attendance/rules";
import PendingDecisions from "../approvals/PendingDecisions";
import { getEmployeeByUser, listEmployeesForPicker, listRequestsForEmployee, NO_EMPLOYEE_MESSAGE } from "@/modules/regularisation/queries";
import { canManageRegularisation, checkCancel } from "@/modules/regularisation/rules";
import AttendanceTabs from "../attendance/AttendanceTabs";
import ApplyRegularisationDialog from "./ApplyRegularisationDialog";
import CancelRegularisationButton from "./CancelRegularisationButton";
import { StatusChip } from "./RegularisationParts";
import RegularisationTabs from "./RegularisationTabs";

export const metadata: Metadata = { title: "Attendance regularisation" };

export default async function RegularisationPage() {
  const user = await requireModule("regularisation");
  const showTeam = await canOpenTeamAttendance(user);
  const manage = canManageRegularisation(user.role);
  const today = istToday();
  const employee = await getEmployeeByUser(user.id);
  const employees = manage ? await listEmployeesForPicker() : [];

  const header = (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start", justifyContent: "space-between" }}>
      <Box>
        <Typography variant="h4" component="h1">
          Attendance regularisation
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
          Request a correction when you forgot to punch or punched at the wrong time. Your reporting manager, then HR, approve.
          Approved punches are added to that day with source Regularisation.
        </Typography>
      </Box>
      {employee && (
        <ApplyRegularisationDialog today={today} canApplyForOthers={manage} employees={employees} />
      )}
    </Box>
  );

  if (!employee) {
    return (
      <Stack spacing={3}>
        {header}
        <AttendanceTabs active="regularisation" showTeam={showTeam} />
        <RegularisationTabs showManage={manage} />
        <Alert
          severity="info"
          variant="outlined"
          action={
            manage ? (
              <LinkButton href="/modules/employees" color="inherit" size="small">
                Open Employee master
              </LinkButton>
            ) : undefined
          }
        >
          <Typography sx={{ fontWeight: 700 }}>Your login is not linked to an employee record</Typography>
          <Typography variant="body2">{NO_EMPLOYEE_MESSAGE}</Typography>
        </Alert>
        {manage && (
          <ApplyRegularisationDialog
            today={today}
            canApplyForOthers
            employees={employees}
            disabledReason={employees.length === 0 ? "Add an employee in Employee master first." : undefined}
          />
        )}
      </Stack>
    );
  }

  const canUseApprovals = canOpenModule(user.role, "approvals", user.assignedModules);
  const [requests, pendingDecisions] = await Promise.all([
    listRequestsForEmployee(employee.id),
    canUseApprovals ? Promise.resolve([]) : listPendingFor(user),
  ]);

  return (
    <Stack spacing={3}>
      {header}
      <AttendanceTabs active="regularisation" showTeam={showTeam} />
      <RegularisationTabs showManage={manage} />
      {!canUseApprovals && <PendingDecisions items={pendingDecisions} typeKey="regularisation" />}

      {requests.length === 0 ? (
        <Alert severity="info" variant="outlined">
          You have no regularisation requests yet. Use <strong>Request correction</strong> when a punch is missing or wrong.
        </Alert>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="My regularisation requests">
            <TableHead>
              <TableRow>
                <TableCell>Day</TableCell>
                <TableCell>Punches</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Submitted</TableCell>
                <TableCell align="right"> </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {requests.map((r) => {
                const canCancel = checkCancel({ status: r.status, actorIsOwner: true, actorRole: user.role }).ok;
                return (
                  <TableRow key={r.id} hover>
                    <TableCell>
                      <Link href={`/modules/regularisation/${r.id}`} style={{ color: "inherit" }}>
                        {r.date}
                      </Link>
                    </TableCell>
                    <TableCell sx={{ maxWidth: 280 }}>
                      <Typography variant="body2">{r.punches.map((p) => `${p.kindLabel} ${p.atLabel}`).join("; ")}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                        {r.reason}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <StatusChip status={r.status} />
                    </TableCell>
                    <TableCell>{r.createdAt}</TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
                        <LinkButton href={`/modules/regularisation/${r.id}`} size="small" variant="text">
                          Open
                        </LinkButton>
                        {canCancel && <CancelRegularisationButton requestId={r.id} />}
                      </Stack>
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

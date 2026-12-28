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
import { reportingManagerIdFor } from "@/modules/employees/queries";
import { canOpenModule } from "@/modules/registry";
import { formatDateTimeIST } from "@/lib/format";
import { countPendingFor, listPendingFor } from "@/modules/approvals/service";
import PendingDecisions from "../approvals/PendingDecisions";
import {
  getEmployeeByUser,
  holidaysForWindow,
  listBusyRanges,
  listRequestableEmployees,
  listRequestsForEmployee,
  NO_EMPLOYEE_MESSAGE,
} from "@/modules/wfh/queries";
import { canManageWfh, checkCancel, formatDateRange, formatWfhDays, istToday } from "@/modules/wfh/rules";
import CancelWfhButton from "./CancelWfhButton";
import RequestWfhDialog from "./RequestWfhDialog";
import { WfhStatusChip } from "./WfhParts";
import WfhTabs from "./WfhTabs";

export const metadata: Metadata = { title: "Work from home" };

export default async function WfhPage() {
  const user = await requireModule("wfh");
  const manage = canManageWfh(user.role);
  const today = istToday();
  const canUseApprovals = canOpenModule(user.role, "approvals", user.assignedModules);
  const [employee, approvalsWaiting, people, pendingDecisions] = await Promise.all([
    getEmployeeByUser(user.id),
    countPendingFor(user),
    manage ? listRequestableEmployees() : Promise.resolve([]),
    canUseApprovals ? Promise.resolve([]) : listPendingFor(user),
  ]);

  const header = (
    <Box>
      <Typography variant="h4" component="h1">
        Work from home
      </Typography>
      <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 700 }}>
        Request working days away from the office. Your reporting manager and then HR approve each request. Weekly offs and company holidays are not counted.
        {manage ? " HR can also request on behalf of an employee and see every request." : ""}
      </Typography>
    </Box>
  );

  if (!employee && !manage) {
    return (
      <Stack spacing={3}>
        {header}
        <WfhTabs showManage={false} />
        <Alert severity="info" variant="outlined">
          <Typography sx={{ fontWeight: 700 }}>Your login is not linked to an employee record</Typography>
          <Typography variant="body2">{NO_EMPLOYEE_MESSAGE}</Typography>
        </Alert>
      </Stack>
    );
  }

  const [requests, existing, holidays, managerId] = await Promise.all([
    employee ? listRequestsForEmployee(employee.id) : Promise.resolve([]),
    employee ? listBusyRanges(employee.id) : Promise.resolve([]),
    holidaysForWindow(today),
    manage ? null : reportingManagerIdFor(user.id),
  ]);

  const dialogEmployee = employee
    ? { dateOfJoining: employee.dateOfJoining, dateOfLeaving: employee.dateOfLeaving, status: employee.status }
    : { dateOfJoining: "2000-01-01", dateOfLeaving: null, status: "ACTIVE" as const };

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start", justifyContent: "space-between" }}>
        {header}
        {(employee || manage) && (
          <RequestWfhDialog
            today={today}
            employee={dialogEmployee}
            holidays={holidays}
            existing={existing}
            employees={manage ? people : undefined}
            selfEmployeeId={employee?.id ?? null}
            disabledReason={
              employee?.status === "EXITED"
                ? "Employees who have left cannot request work from home."
                : !employee && people.length === 0
                  ? "Link an employee login before requesting on someone's behalf."
                  : undefined
            }
          />
        )}
      </Box>
      <WfhTabs showManage={manage} showTeam={managerId !== null} />

      {!employee && (
        <Alert
          severity="info"
          variant="outlined"
          action={
            <LinkButton href="/modules/employees" color="inherit" size="small">
              Open Employee master
            </LinkButton>
          }
        >
          <Typography sx={{ fontWeight: 700 }}>Your login is not linked to an employee record</Typography>
          <Typography variant="body2">{NO_EMPLOYEE_MESSAGE}</Typography>
          <Typography variant="body2" sx={{ mt: 1 }}>
            As HR or Admin you can still request work from home for an employee who has a portal login.
          </Typography>
        </Alert>
      )}

      {canUseApprovals && approvalsWaiting > 0 && (
        <Alert severity="warning" variant="outlined" action={<LinkButton href="/modules/approvals" color="inherit" size="small">Review</LinkButton>}>
          {approvalsWaiting} {approvalsWaiting === 1 ? "request is" : "requests are"} waiting for your decision in Approvals.
        </Alert>
      )}
      {!canUseApprovals && <PendingDecisions items={pendingDecisions} typeKey="wfh" />}

      <Box>
        <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
          My requests
        </Typography>
        {requests.length === 0 ? (
          <Paper variant="outlined" sx={{ py: 5, px: 2, textAlign: "center" }}>
            <Typography sx={{ fontWeight: 600 }}>You have not requested work from home yet.</Typography>
            <Typography variant="body2" color="text.secondary">
              Use &ldquo;Request work from home&rdquo; above. Your manager and HR are notified and you will see the decision here.
            </Typography>
          </Paper>
        ) : (
          <>
            <TableContainer component={Paper} variant="outlined" sx={{ display: { xs: "none", md: "block" } }}>
              <Table size="small" aria-label="My work-from-home requests">
                <TableHead>
                  <TableRow>
                    <TableCell>Dates</TableCell>
                    <TableCell align="right">Working days</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Requested</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {requests.map((r) => {
                    const range = formatDateRange(r.startDate, r.endDate);
                    const cancel = checkCancel({ status: r.status, startDate: r.startDate, today, actorIsOwner: true, actorRole: user.role, reason: "" });
                    return (
                      <TableRow key={r.id} hover>
                        <TableCell sx={{ fontWeight: 600 }}>{range}</TableCell>
                        <TableCell align="right">{formatWfhDays(r.days)}</TableCell>
                        <TableCell>
                          <WfhStatusChip status={r.status} />
                        </TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateTimeIST(r.createdAt)}</TableCell>
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          <LinkButton href={`/modules/wfh/${r.id}`} size="small" variant="text">
                            Details
                          </LinkButton>
                          {cancel.ok && <CancelWfhButton requestId={r.id} label={range} reasonRequired={false} />}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            <Stack component="ul" spacing={1.5} sx={{ display: { xs: "flex", md: "none" }, listStyle: "none", p: 0, m: 0 }} aria-label="My work-from-home requests">
              {requests.map((r) => {
                const range = formatDateRange(r.startDate, r.endDate);
                const cancel = checkCancel({ status: r.status, startDate: r.startDate, today, actorIsOwner: true, actorRole: user.role, reason: "" });
                return (
                  <Paper component="li" key={r.id} variant="outlined" sx={{ p: 2 }}>
                    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, alignItems: "flex-start" }}>
                      <Typography sx={{ fontWeight: 700 }}>{range}</Typography>
                      <WfhStatusChip status={r.status} />
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      {formatWfhDays(r.days)} · requested {formatDateTimeIST(r.createdAt)}
                    </Typography>
                    <Box sx={{ mt: 1, display: "flex", gap: 1, flexWrap: "wrap" }}>
                      <LinkButton href={`/modules/wfh/${r.id}`} size="small" variant="outlined" color="secondary">
                        Details
                      </LinkButton>
                      {cancel.ok && <CancelWfhButton requestId={r.id} label={range} reasonRequired={false} />}
                    </Box>
                  </Paper>
                );
              })}
            </Stack>
          </>
        )}
      </Box>
      <Typography variant="caption" color="text.secondary">
        Need something else? <Link href="/modules/leave">Open leave</Link>
        {canUseApprovals ? (
          <>
            {" "}
            or check <Link href="/modules/approvals?tab=mine">your approvals</Link>.
          </>
        ) : (
          "."
        )}
      </Typography>
    </Stack>
  );
}

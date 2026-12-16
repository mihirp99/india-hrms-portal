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
import { formatDateTimeIST } from "@/lib/format";
import { countPendingFor } from "@/modules/approvals/service";
import { getOffDays } from "@/modules/leave/calendar";
import { getAllTypeBalances, getBalanceCards, getEmployeeByUser, listLeaveTypes, listRequestsForEmployee, NO_EMPLOYEE_MESSAGE } from "@/modules/leave/queries";
import { addDays, canManageLeave, checkCancel, formatDays, istToday, yearOf, type EmployeeFacts, type LeaveTypeRules } from "@/modules/leave/rules";
import { ensureGrantsFor } from "@/modules/leave/service";
import ApplyLeaveDialog, { type ApplyType } from "./ApplyLeaveDialog";
import CancelLeaveButton from "./CancelLeaveButton";
import LeaveTabs from "./LeaveTabs";
import { BalanceCard, LeaveStatusChip, describeRange } from "./LeaveParts";

export const metadata: Metadata = { title: "My leave" };

export default async function LeavePage({ searchParams }: PageProps<"/modules/leave">) {
  const user = await requireModule("leave");
  const manage = canManageLeave(user.role);
  const params = await searchParams;
  const today = istToday();
  const thisYear = yearOf(today);
  const yearParam = Number.parseInt((Array.isArray(params.year) ? params.year[0] : params.year) ?? "", 10);
  const year = Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= thisYear + 1 ? yearParam : thisYear;

  const [employee, allTypes, approvalsWaiting] = await Promise.all([getEmployeeByUser(user.id), listLeaveTypes(), countPendingFor(user)]);

  const header = (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start", justifyContent: "space-between" }}>
      <Box>
        <Typography variant="h4" component="h1">
          Leave
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 700 }}>
          Your leave balances for {year}, your requests and their approval status. The leave year is the calendar year (1 Jan to 31 Dec).
        </Typography>
      </Box>
    </Box>
  );

  if (!employee) {
    return (
      <Stack spacing={3}>
        {header}
        <LeaveTabs showManage={manage} />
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
          {manage && <Typography variant="body2" sx={{ mt: 1 }}>As HR or Admin you can do this yourself: create or open the employee in Employee master and choose your login under Portal access.</Typography>}
        </Alert>
      </Stack>
    );
  }

  await ensureGrantsFor(employee, [thisYear, thisYear + 1].filter((y) => y >= yearOf(employee.dateOfJoining)));
  const facts: EmployeeFacts = { dateOfJoining: employee.dateOfJoining, gender: employee.gender, status: employee.status };
  const [cards, requests, balances, holidays] = await Promise.all([
    getBalanceCards(employee.id, year),
    listRequestsForEmployee(employee.id),
    getAllTypeBalances(employee.id, [thisYear, thisYear + 1]),
    getOffDays(addDays(today, -60), `${thisYear + 1}-12-31`),
  ]);

  const applyTypes: ApplyType[] = allTypes
    .filter((t) => t.isActive && (!t.applicableGender || t.applicableGender === employee.gender))
    .map((t): ApplyType => ({
      id: t.id,
      name: t.name,
      annualQuota: t.annualQuota,
      allowHalfDay: t.allowHalfDay,
      allowNegativeBalance: t.allowNegativeBalance,
      maxConsecutiveDays: t.maxConsecutiveDays,
      minNoticeDays: t.minNoticeDays,
      requiresReasonAlways: t.requiresReasonAlways,
      attachmentRequiredAfterDays: t.attachmentRequiredAfterDays,
      countWeekendsAndHolidays: t.countWeekendsAndHolidays,
      applicableGender: t.applicableGender,
      isActive: t.isActive,
    }) satisfies LeaveTypeRules & { id: string });
  const existing = requests.filter((r) => r.status === "PENDING" || r.status === "APPROVED").map((r) => ({ startDate: r.startDate, endDate: r.endDate, startHalf: r.startHalf, endHalf: r.endHalf }));
  const noTypes = allTypes.filter((t) => t.isActive).length === 0;
  const canGoBack = year > yearOf(employee.dateOfJoining);

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start", justifyContent: "space-between" }}>
        {header}
        <ApplyLeaveDialog
          types={applyTypes}
          balances={balances}
          holidays={[...holidays]}
          existing={existing}
          employee={facts}
          today={today}
          disabledReason={noTypes ? "No leave types have been set up yet." : employee.status === "EXITED" ? "Employees who have left cannot apply." : undefined}
        />
      </Box>
      <LeaveTabs showManage={manage} />

      {approvalsWaiting > 0 && (
        <Alert severity="warning" variant="outlined" action={<LinkButton href="/modules/approvals" color="inherit" size="small">Review</LinkButton>}>
          {approvalsWaiting} {approvalsWaiting === 1 ? "request is" : "requests are"} waiting for your decision in Approvals.
        </Alert>
      )}

      {noTypes && (
        <Alert severity="info" variant="outlined" action={manage ? <LinkButton href="/modules/leave/types" color="inherit" size="small">Set up leave types</LinkButton> : undefined}>
          {manage ? "No leave types exist yet. Add the company's leave types (or the optional suggested examples) so employees can apply." : "HR has not set up leave types yet. You will be able to apply once they have."}
        </Alert>
      )}

      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        {canGoBack ? (
          <LinkButton href={`/modules/leave?year=${year - 1}`} variant="outlined" color="secondary" size="small">
            &larr; {year - 1}
          </LinkButton>
        ) : null}
        <Typography component="h2" variant="h6" sx={{ px: 1 }}>
          Balances for {year}
        </Typography>
        {year < thisYear + 1 && (
          <LinkButton href={`/modules/leave?year=${year + 1}`} variant="outlined" color="secondary" size="small">
            {year + 1} &rarr;
          </LinkButton>
        )}
        {year !== thisYear && (
          <LinkButton href="/modules/leave" variant="text" color="secondary" size="small">
            This year
          </LinkButton>
        )}
      </Stack>

      {cards.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 5, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>No balances to show for {year}.</Typography>
          <Typography variant="body2" color="text.secondary">
            {noTypes ? "Leave types have not been set up yet." : "Your yearly quota is granted at the start of the leave year."}
          </Typography>
        </Paper>
      ) : (
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(3, 1fr)" } }}>
          {cards.map((card) => (
            <BalanceCard key={card.leaveTypeId} card={card} year={year} />
          ))}
        </Box>
      )}

      <Box>
        <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
          My requests
        </Typography>
        {requests.length === 0 ? (
          <Paper variant="outlined" sx={{ py: 5, px: 2, textAlign: "center" }}>
            <Typography sx={{ fontWeight: 600 }}>You have not applied for any leave yet.</Typography>
            <Typography variant="body2" color="text.secondary">
              Use &ldquo;Apply for leave&rdquo; above. Your manager and HR are notified and you will see the decision here.
            </Typography>
          </Paper>
        ) : (
          <>
            <TableContainer component={Paper} variant="outlined" sx={{ display: { xs: "none", md: "block" } }}>
              <Table size="small" aria-label="My leave requests">
                <TableHead>
                  <TableRow>
                    <TableCell>Leave</TableCell>
                    <TableCell>Dates</TableCell>
                    <TableCell align="right">Days</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Requested</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {requests.map((r) => {
                    const when = describeRange(r);
                    const cancel = checkCancel({ status: r.status, startDate: r.startDate, today, actorIsOwner: true, actorRole: user.role, reason: "" });
                    return (
                      <TableRow key={r.id} hover>
                        <TableCell sx={{ fontWeight: 600 }}>{r.typeName}</TableCell>
                        <TableCell>
                          {when.range}
                          {when.note && (
                            <Typography variant="caption" color="text.secondary" component="div">
                              {when.note}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right">{formatDays(r.days)}</TableCell>
                        <TableCell>
                          <LeaveStatusChip status={r.status} />
                        </TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateTimeIST(r.createdAt)}</TableCell>
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          <LinkButton href={`/modules/leave/${r.id}`} size="small" variant="text">
                            Details
                          </LinkButton>
                          {cancel.ok && <CancelLeaveButton requestId={r.id} label={`${r.typeName}, ${when.range}`} returnsDays={cancel.reverses} reasonRequired={false} />}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>

            <Stack component="ul" spacing={1.5} sx={{ display: { xs: "flex", md: "none" }, listStyle: "none", p: 0, m: 0 }} aria-label="My leave requests">
              {requests.map((r) => {
                const when = describeRange(r);
                const cancel = checkCancel({ status: r.status, startDate: r.startDate, today, actorIsOwner: true, actorRole: user.role, reason: "" });
                return (
                  <Paper component="li" key={r.id} variant="outlined" sx={{ p: 2 }}>
                    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, alignItems: "flex-start" }}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 700 }}>{r.typeName}</Typography>
                        <Typography variant="body2">{when.range}</Typography>
                        {when.note && (
                          <Typography variant="caption" color="text.secondary">
                            {when.note}
                          </Typography>
                        )}
                      </Box>
                      <LeaveStatusChip status={r.status} />
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      {formatDays(r.days)} · requested {formatDateTimeIST(r.createdAt)}
                    </Typography>
                    <Box sx={{ mt: 1, display: "flex", gap: 1, flexWrap: "wrap" }}>
                      <LinkButton href={`/modules/leave/${r.id}`} size="small" variant="outlined" color="secondary">
                        Details
                      </LinkButton>
                      {cancel.ok && <CancelLeaveButton requestId={r.id} label={`${r.typeName}, ${when.range}`} returnsDays={cancel.reverses} reasonRequired={false} />}
                    </Box>
                  </Paper>
                );
              })}
            </Stack>
          </>
        )}
      </Box>
      <Typography variant="caption" color="text.secondary">
        Need something else? <Link href="/modules/holidays">See the holiday calendar</Link> or check <Link href="/modules/approvals?tab=mine">your approvals</Link>.
      </Typography>
    </Stack>
  );
}

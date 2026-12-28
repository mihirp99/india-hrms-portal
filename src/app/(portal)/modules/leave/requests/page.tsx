import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { LinkButton } from "@/components/LinkButton";
import { formatDateTimeIST } from "@/lib/format";
import { requireLeaveTeamView } from "@/modules/leave/access";
import { LEAVE_STATUSES, hasLeaveFilters, leaveListHref, parseLeaveFilters } from "@/modules/leave/filters";
import { listAllRequests, listLeaveTypes } from "@/modules/leave/queries";
import { STATUS_LABELS, formatDays } from "@/modules/leave/rules";
import LeaveTabs from "../LeaveTabs";
import { LeaveStatusChip, describeRange } from "../LeaveParts";

export const metadata: Metadata = { title: "All requests - Leave" };

const selectProps = { select: { native: true }, inputLabel: { shrink: true } } as const;

export default async function AllRequestsPage({ searchParams }: PageProps<"/modules/leave/requests">) {
  const { managerId } = await requireLeaveTeamView();
  const manage = managerId === null;
  const filters = parseLeaveFilters(await searchParams);
  const [{ rows, total, pages, byStatus }, types] = await Promise.all([listAllRequests(filters, managerId), listLeaveTypes()]);
  const page = Math.min(filters.page, pages);
  const filtered = hasLeaveFilters(filters);

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Leave
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 700 }}>
          {manage
            ? "Every leave request in the company, newest first. Open one to see its approval steps or to cancel it on the employee's behalf."
            : "Leave requests from the people who report to you, newest first. Open one to see its details."}
        </Typography>
      </Box>
      <LeaveTabs showManage={manage} showTeam />

      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
        {LEAVE_STATUSES.map((s) => (
          <Link key={s} href={leaveListHref({ ...filters, status: filters.status === s ? "" : s }, 1)} style={{ textDecoration: "none" }}>
            <Chip
              label={`${byStatus[s]} ${STATUS_LABELS[s].toLowerCase()}`}
              color={s === "PENDING" ? "warning" : s === "APPROVED" ? "success" : "default"}
              variant={filters.status === s ? "filled" : "outlined"}
              sx={{ cursor: "pointer" }}
            />
          </Link>
        ))}
      </Stack>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box component="form" method="get" action="/modules/leave/requests" aria-label="Filter leave requests" sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "2fr repeat(4, 1fr) auto" }, alignItems: "end" }}>
          <TextField name="q" label="Search employee name or code" defaultValue={filters.q} size="small" />
          <TextField name="status" label="Status" select defaultValue={filters.status} size="small" slotProps={selectProps}>
            <option value="">Any status</option>
            {LEAVE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </TextField>
          <TextField name="type" label="Leave type" select defaultValue={filters.typeId} size="small" slotProps={selectProps}>
            <option value="">All types</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.isActive ? "" : " (inactive)"}
              </option>
            ))}
          </TextField>
          <TextField name="from" label="Leave on or after" type="date" defaultValue={filters.from} size="small" slotProps={{ inputLabel: { shrink: true } }} />
          <TextField name="to" label="Leave on or before" type="date" defaultValue={filters.to} size="small" slotProps={{ inputLabel: { shrink: true } }} />
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button type="submit" variant="contained">
              Apply
            </Button>
            {filtered && (
              <LinkButton href="/modules/leave/requests" variant="text" color="secondary">
                Clear
              </LinkButton>
            )}
          </Box>
        </Box>
      </Paper>

      {rows.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>{filtered ? "No leave requests match these filters." : (manage ? "Nobody has applied for leave yet." : "Nobody in your team has applied for leave yet.")}</Typography>
          <Typography variant="body2" color="text.secondary">
            {filtered ? "Try removing a filter." : (manage ? "Requests appear here as soon as an employee applies." : "Requests appear here as soon as someone who reports to you applies.")}
          </Typography>
        </Paper>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" aria-live="polite">
            {total} request{total === 1 ? "" : "s"}
            {filtered ? " match" : ""}, page {page} of {pages}
          </Typography>
          <TableContainer component={Paper} variant="outlined" sx={{ display: { xs: "none", md: "block" } }}>
            <Table size="small" aria-label="All leave requests">
              <TableHead>
                <TableRow>
                  <TableCell>Employee</TableCell>
                  <TableCell>Leave</TableCell>
                  <TableCell>Dates</TableCell>
                  <TableCell align="right">Days</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Requested</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell sx={{ fontWeight: 600 }}>
                      {r.employeeName}
                      <Typography variant="caption" color="text.secondary" component="div">
                        {r.employeeCode}
                      </Typography>
                    </TableCell>
                    <TableCell>{r.typeName}</TableCell>
                    <TableCell>{describeRange(r).range}</TableCell>
                    <TableCell align="right">{formatDays(r.days)}</TableCell>
                    <TableCell>
                      <LeaveStatusChip status={r.status} />
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateTimeIST(r.createdAt)}</TableCell>
                    <TableCell align="right">
                      <LinkButton href={`/modules/leave/${r.id}`} size="small" variant="text">
                        Open
                      </LinkButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Stack component="ul" spacing={1.5} sx={{ display: { xs: "flex", md: "none" }, listStyle: "none", p: 0, m: 0 }} aria-label="All leave requests">
            {rows.map((r) => (
              <Paper component="li" key={r.id} variant="outlined" sx={{ p: 2 }}>
                <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, alignItems: "flex-start" }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700 }}>{r.employeeName}</Typography>
                    <Typography variant="body2">
                      {r.typeName}: {describeRange(r).range}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {formatDays(r.days)} · requested {formatDateTimeIST(r.createdAt)}
                    </Typography>
                  </Box>
                  <LeaveStatusChip status={r.status} />
                </Box>
                <LinkButton href={`/modules/leave/${r.id}`} size="small" variant="outlined" color="secondary" sx={{ mt: 1 }}>
                  Open
                </LinkButton>
              </Paper>
            ))}
          </Stack>
          {pages > 1 && (
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center" }}>
              <LinkButton href={leaveListHref(filters, page - 1)} disabled={page <= 1} variant="outlined" color="secondary" size="small">
                Previous
              </LinkButton>
              <Typography variant="body2">
                Page {page} of {pages}
              </Typography>
              <LinkButton href={leaveListHref(filters, page + 1)} disabled={page >= pages} variant="outlined" color="secondary" size="small">
                Next
              </LinkButton>
            </Stack>
          )}
        </>
      )}
    </Stack>
  );
}

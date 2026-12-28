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
import { requireWfhTeamView } from "@/modules/wfh/access";
import { WFH_STATUSES, hasWfhFilters, parseWfhFilters, wfhListHref } from "@/modules/wfh/filters";
import { listAllRequests } from "@/modules/wfh/queries";
import { WFH_STATUS_LABELS, formatDateRange } from "@/modules/wfh/rules";
import { WfhStatusChip } from "../WfhParts";
import WfhTabs from "../WfhTabs";

export const metadata: Metadata = { title: "All requests - Work from home" };

const selectProps = { select: { native: true }, inputLabel: { shrink: true } } as const;

export default async function AllWfhRequestsPage({ searchParams }: PageProps<"/modules/wfh/requests">) {
  const { managerId } = await requireWfhTeamView();
  const manage = managerId === null;
  const filters = parseWfhFilters(await searchParams);
  const { rows, total, pages, byStatus } = await listAllRequests(filters, managerId);
  const page = Math.min(filters.page, pages);
  const filtered = hasWfhFilters(filters);

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Work from home
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 700 }}>
          {manage
            ? "Every work-from-home request, newest first. Open one to see its approval steps or to cancel it on the employee's behalf."
            : "Work-from-home requests from the people who report to you, newest first. Open one to see its details."}
        </Typography>
      </Box>
      <WfhTabs showManage={manage} showTeam />

      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
        {WFH_STATUSES.map((s) => (
          <Link key={s} href={wfhListHref({ ...filters, status: filters.status === s ? "" : s }, 1)} style={{ textDecoration: "none" }}>
            <Chip
              label={`${byStatus[s]} ${WFH_STATUS_LABELS[s].toLowerCase()}`}
              color={s === "PENDING" ? "warning" : s === "APPROVED" ? "success" : "default"}
              variant={filters.status === s ? "filled" : "outlined"}
              sx={{ cursor: "pointer" }}
            />
          </Link>
        ))}
      </Stack>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box
          component="form"
          method="get"
          action="/modules/wfh/requests"
          aria-label="Filter work-from-home requests"
          sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "2fr repeat(3, 1fr) auto" }, alignItems: "end" }}
        >
          <TextField name="q" label="Search employee name or code" defaultValue={filters.q} size="small" />
          <TextField name="status" label="Status" select defaultValue={filters.status} size="small" slotProps={selectProps}>
            <option value="">Any status</option>
            {WFH_STATUSES.map((s) => (
              <option key={s} value={s}>
                {WFH_STATUS_LABELS[s]}
              </option>
            ))}
          </TextField>
          <TextField name="from" label="On or after" type="date" defaultValue={filters.from} size="small" slotProps={{ inputLabel: { shrink: true } }} />
          <TextField name="to" label="On or before" type="date" defaultValue={filters.to} size="small" slotProps={{ inputLabel: { shrink: true } }} />
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button type="submit" variant="contained">
              Apply
            </Button>
            {filtered && (
              <LinkButton href="/modules/wfh/requests" variant="text" color="secondary">
                Clear
              </LinkButton>
            )}
          </Box>
        </Box>
      </Paper>

      {rows.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>{filtered ? "No requests match these filters." : (manage ? "Nobody has requested work from home yet." : "Nobody in your team has requested work from home yet.")}</Typography>
          <Typography variant="body2" color="text.secondary">
            {filtered ? "Try removing a filter." : (manage ? "Requests appear here as soon as an employee asks." : "Requests appear here as soon as someone who reports to you asks.")}
          </Typography>
        </Paper>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" aria-live="polite">
            {total} request{total === 1 ? "" : "s"}
            {filtered ? " match" : ""}, page {page} of {pages}
          </Typography>
          <TableContainer component={Paper} variant="outlined" sx={{ display: { xs: "none", md: "block" } }}>
            <Table size="small" aria-label="All work-from-home requests">
              <TableHead>
                <TableRow>
                  <TableCell>Employee</TableCell>
                  <TableCell>Dates</TableCell>
                  <TableCell align="right">Working days</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Requested</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>
                      {r.employeeName}
                      <Typography variant="caption" color="text.secondary" component="div">
                        {r.employeeCode}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateRange(r.startDate, r.endDate)}</TableCell>
                    <TableCell align="right">{r.days}</TableCell>
                    <TableCell>
                      <WfhStatusChip status={r.status} />
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateTimeIST(r.createdAt)}</TableCell>
                    <TableCell align="right">
                      <LinkButton href={`/modules/wfh/${r.id}`} size="small" variant="text">
                        Open
                      </LinkButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Stack component="ul" spacing={1.5} sx={{ display: { xs: "flex", md: "none" }, listStyle: "none", p: 0, m: 0 }} aria-label="All work-from-home requests">
            {rows.map((r) => (
              <Paper component="li" key={r.id} variant="outlined" sx={{ p: 2 }}>
                <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, alignItems: "flex-start" }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700 }}>{r.employeeName}</Typography>
                    <Typography variant="caption" color="text.secondary" component="div">
                      {r.employeeCode}
                    </Typography>
                    <Typography variant="body2">{formatDateRange(r.startDate, r.endDate)}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {r.days} working {r.days === 1 ? "day" : "days"} · requested {formatDateTimeIST(r.createdAt)}
                    </Typography>
                  </Box>
                  <WfhStatusChip status={r.status} />
                </Box>
                <LinkButton href={`/modules/wfh/${r.id}`} size="small" variant="outlined" color="secondary" sx={{ mt: 1 }}>
                  Open
                </LinkButton>
              </Paper>
            ))}
          </Stack>
          {pages > 1 && (
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center" }}>
              <LinkButton href={wfhListHref(filters, page - 1)} disabled={page <= 1} variant="outlined" color="secondary" size="small">
                Previous
              </LinkButton>
              <Typography variant="body2">
                Page {page} of {pages}
              </Typography>
              <LinkButton href={wfhListHref(filters, page + 1)} disabled={page >= pages} variant="outlined" color="secondary" size="small">
                Next
              </LinkButton>
            </Stack>
          )}
        </>
      )}
    </Stack>
  );
}

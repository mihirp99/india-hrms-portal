import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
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
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { canOpenTeamAttendance } from "@/modules/attendance/queries";
import { istToday } from "@/modules/attendance/rules";
import { listAllRequests, listEmployeesForPicker } from "@/modules/regularisation/queries";
import { STATUS_LABELS, canManageRegularisation } from "@/modules/regularisation/rules";
import AttendanceTabs from "../../attendance/AttendanceTabs";
import ApplyRegularisationDialog from "../ApplyRegularisationDialog";
import { StatusChip } from "../RegularisationParts";
import RegularisationTabs from "../RegularisationTabs";

export const metadata: Metadata = { title: "All regularisation requests" };

export default async function RegularisationRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireModule("regularisation");
  const showTeam = await canOpenTeamAttendance(user);
  if (!canManageRegularisation(user.role)) redirect("/forbidden");

  const params = await searchParams;
  const statusRaw = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = statusRaw && statusRaw in STATUS_LABELS ? statusRaw : "";
  const pageRaw = Number.parseInt((Array.isArray(params.page) ? params.page[0] : params.page) ?? "1", 10);
  const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;

  const [{ total, pageSize, rows }, employees] = await Promise.all([
    listAllRequests({ status: status || undefined, page }),
    listEmployeesForPicker(),
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const today = istToday();

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start", justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h4" component="h1">
            All regularisation requests
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 700 }}>
            Every attendance correction in the company. Approve from the request page or from Approvals.
          </Typography>
        </Box>
        <ApplyRegularisationDialog today={today} canApplyForOthers employees={employees} />
      </Box>

      <AttendanceTabs active="regularisation" showTeam={showTeam} />
      <RegularisationTabs showManage />

      <Box component="form" method="get" sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "center" }}>
        <TextField select name="status" label="Status" defaultValue={status} size="small" sx={{ minWidth: 200 }}>
          <MenuItem value="">All</MenuItem>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        <Button type="submit" variant="outlined" size="small">
          Filter
        </Button>
      </Box>

      {rows.length === 0 ? (
        <Alert severity="info" variant="outlined">
          No regularisation requests match this filter.
        </Alert>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="All regularisation requests">
            <TableHead>
              <TableRow>
                <TableCell>Employee</TableCell>
                <TableCell>Day</TableCell>
                <TableCell>Punches</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Submitted</TableCell>
                <TableCell align="right"> </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} hover>
                  <TableCell>
                    {r.employeeName}
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                      {r.employeeCode}
                    </Typography>
                  </TableCell>
                  <TableCell>{r.date}</TableCell>
                  <TableCell sx={{ maxWidth: 260 }}>
                    <Typography variant="body2">{r.punches.map((p) => p.kindLabel).join(", ")}</Typography>
                  </TableCell>
                  <TableCell>
                    <StatusChip status={r.status} />
                  </TableCell>
                  <TableCell>{r.createdAt}</TableCell>
                  <TableCell align="right">
                    <Link href={`/modules/regularisation/${r.id}`} style={{ fontSize: 14 }}>
                      Open
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {pages > 1 && (
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Typography variant="body2" color="text.secondary">
            Page {page} of {pages} ({total} total)
          </Typography>
          {page > 1 && (
            <LinkButton size="small" href={`/modules/regularisation/requests?page=${page - 1}${status ? `&status=${status}` : ""}`}>
              Previous
            </LinkButton>
          )}
          {page < pages && (
            <LinkButton size="small" href={`/modules/regularisation/requests?page=${page + 1}${status ? `&status=${status}` : ""}`}>
              Next
            </LinkButton>
          )}
        </Stack>
      )}
    </Stack>
  );
}

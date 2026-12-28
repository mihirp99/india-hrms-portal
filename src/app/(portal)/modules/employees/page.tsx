import type { Metadata } from "next";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Link from "next/link";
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
import PersonAdd from "@mui/icons-material/PersonAdd";
import { LinkButton, LinkCardActionArea } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { EMPLOYEES_PAGE_SIZE, employeesHref, hasActiveFilters, parseEmployeeFilters } from "@/modules/employees/filters";
import { listEmployees, listFormOptions, listManagerOptions } from "@/modules/employees/queries";
import { canManageEmployees, canViewPersonalDetails, canViewSensitive, fullName } from "@/modules/employees/rules";
import { EMPLOYMENT_TYPE_LABELS, EMPLOYEE_STATUSES, STATUS_LABELS, formatCalendarDate } from "@/modules/employees/schema";
import { PersonAvatar, StatusChip } from "./EmployeeParts";

export const metadata: Metadata = { title: "Employee master" };

const selectProps = { select: { native: true }, inputLabel: { shrink: true } } as const;

export default async function EmployeesPage({ searchParams }: PageProps<"/modules/employees">) {
  const viewer = await requireModule("employees");
  const canManage = canManageEmployees(viewer.role);
  const canViewPersonal = canViewPersonalDetails(viewer.role);
  const filters = parseEmployeeFilters(await searchParams);
  const [{ rows, total, pages, byStatus, all }, options, managers] = await Promise.all([listEmployees(filters, canViewPersonal), listFormOptions(), listManagerOptions(undefined, { withCode: false })]);
  const page = Math.min(filters.page, pages);
  const filtered = hasActiveFilters(filters);
  const mastersMissing = canManage && (options.departments.length === 0 || options.designations.length === 0 || options.locations.length === 0);

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start", justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h4" component="h1">
            Employee master
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 680 }}>
            {!canViewPersonal
              ? "Every person who works, or worked, at the company. Finance can review employment details and the statutory PAN, Aadhaar and UAN details. Personal details stay with HR."
              : canViewSensitive(viewer.role)
              ? "Every person who works, or worked, at the company: job details, contact, reporting manager and portal login. Admin and HR can add and edit records. PAN, Aadhaar and UAN are encrypted, shown masked, and updated by the employee in My profile."
              : "Every person who works, or worked, at the company: job details, contact, reporting manager and portal login. Super Admin can add and edit records. PAN, Aadhaar and UAN stay hidden for this role."}
          </Typography>
        </Box>
        {canManage && (
          <LinkButton href="/modules/employees/new" variant="contained" sx={{ whiteSpace: "nowrap" }}>
            <PersonAdd sx={{ mr: 1 }} fontSize="small" />
            Add employee
          </LinkButton>
        )}
      </Box>

      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
        <Chip label={`${all} employee${all === 1 ? "" : "s"}`} variant="outlined" />
        <Chip label={`${byStatus.ACTIVE} active`} variant="outlined" color="success" />
        <Chip label={`${byStatus.ON_NOTICE} on notice`} variant="outlined" color="warning" />
        <Chip label={`${byStatus.EXITED} exited`} variant="outlined" />
      </Stack>

      {mastersMissing && (
        <Alert severity="info" variant="outlined" action={<LinkButton href="/modules/org-masters" color="inherit" size="small">Open masters</LinkButton>}>
          Before adding employees, create at least one department, designation and location under Organisation masters.
        </Alert>
      )}

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box component="form" method="get" action="/modules/employees" aria-label="Filter employees" sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "2fr repeat(5, 1fr)" }, alignItems: "end" }}>
          <TextField name="q" label={canViewPersonal ? "Search name, email or phone" : "Search name, email or code"} defaultValue={filters.q} size="small" />
          <TextField name="department" label="Department" select defaultValue={filters.departmentId} size="small" slotProps={selectProps}>
            <option value="">All departments</option>
            {options.departments.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </TextField>
          <TextField name="designation" label="Designation" select defaultValue={filters.designationId} size="small" slotProps={selectProps}>
            <option value="">All designations</option>
            {options.designations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </TextField>
          <TextField name="location" label="Location" select defaultValue={filters.locationId} size="small" slotProps={selectProps}>
            <option value="">All locations</option>
            {options.locations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </TextField>
          <TextField name="manager" label="Reports to" select defaultValue={filters.managerId} size="small" slotProps={selectProps}>
            <option value="">Anyone</option>
            {managers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </TextField>
          <TextField name="status" label="Status" select defaultValue={filters.status} size="small" slotProps={selectProps}>
            <option value="">All statuses</option>
            {EMPLOYEE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </TextField>
          <Box sx={{ display: "flex", gap: 1, gridColumn: { sm: "1 / -1", lg: "auto" } }}>
            <Button type="submit" variant="outlined" color="secondary">
              Filter
            </Button>
            {filtered && (
              <LinkButton href="/modules/employees" variant="text" color="secondary">
                Clear
              </LinkButton>
            )}
          </Box>
        </Box>
      </Paper>

      {rows.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>{filtered ? "No employees match these filters." : "No employees added yet."}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: filtered || !canManage ? 0 : 2 }}>
            {filtered ? "Try a different search, or clear the filters." : canManage ? "Add the first employee to start building the employee master." : "No employee records are on file yet."}
          </Typography>
          {!filtered && canManage && (
            <LinkButton href="/modules/employees/new" variant="contained">
              Add employee
            </LinkButton>
          )}
        </Paper>
      ) : (
        <>
          <TableContainer component={Paper} variant="outlined" sx={{ display: { xs: "none", md: "block" } }}>
            <Table size="small" aria-label="Employees">
              <TableHead>
                <TableRow>
                  <TableCell>Employee</TableCell>
                  <TableCell>Department / designation</TableCell>
                  <TableCell>Location</TableCell>
                  <TableCell>Reports to</TableCell>
                  <TableCell>Joined</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((e) => (
                  <TableRow key={e.id} hover>
                    <TableCell>
                      <Box sx={{ display: "flex", gap: 1.5, alignItems: "center" }}>
                        <PersonAvatar firstName={e.firstName} lastName={e.lastName} />
                        <Box sx={{ minWidth: 0 }}>
                          <Link href={`/modules/employees/${e.id}`} style={{ fontWeight: 700, color: "inherit", textDecoration: "none" }}>
                            {fullName(e)}
                          </Link>
                          <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                            {e.workEmail}
                          </Typography>
                        </Box>
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{e.department.name}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {e.designation.name} - {EMPLOYMENT_TYPE_LABELS[e.employmentType]}
                      </Typography>
                    </TableCell>
                    <TableCell>{e.location.name}</TableCell>
                    <TableCell>
                      {e.reportingManager ? (
                        <Link href={`/modules/employees/${e.reportingManager.id}`} style={{ color: "inherit" }}>
                          {fullName(e.reportingManager)}
                        </Link>
                      ) : (
                        <Typography component="span" variant="body2" color="text.secondary">
                          -
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>{formatCalendarDate(e.dateOfJoining)}</TableCell>
                    <TableCell>
                      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.5 }}>
                        <StatusChip status={e.status} />
                        {canViewPersonal && e.userId && <Chip size="small" variant="outlined" label="Portal login" />}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          <Stack spacing={1.5} sx={{ display: { xs: "flex", md: "none" } }} component="ul" aria-label="Employees" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {rows.map((e) => (
              <li key={e.id}>
                <Card variant="outlined">
                  <LinkCardActionArea href={`/modules/employees/${e.id}`} sx={{ p: 2 }}>
                    <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", mb: 1 }}>
                      <PersonAvatar firstName={e.firstName} lastName={e.lastName} size={40} />
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography sx={{ fontWeight: 700 }}>{fullName(e)}</Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                          {e.workEmail}
                        </Typography>
                      </Box>
                      <StatusChip status={e.status} />
                    </Box>
                    <Typography variant="body2">
                      {e.designation.name}, {e.department.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {e.location.name} - joined {formatCalendarDate(e.dateOfJoining)}
                      {e.reportingManager ? ` - reports to ${fullName(e.reportingManager)}` : ""}
                    </Typography>
                  </LinkCardActionArea>
                </Card>
              </li>
            ))}
          </Stack>
        </>
      )}

      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {total === 0 ? "0 employees" : `Showing ${(page - 1) * EMPLOYEES_PAGE_SIZE + 1}-${Math.min(page * EMPLOYEES_PAGE_SIZE, total)} of ${total}`}
        </Typography>
        {pages > 1 && (
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <LinkButton href={employeesHref(filters, page - 1)} disabled={page <= 1} variant="outlined" color="secondary" size="small">
              Previous
            </LinkButton>
            <Typography variant="body2">
              Page {page} of {pages}
            </Typography>
            <LinkButton href={employeesHref(filters, page + 1)} disabled={page >= pages} variant="outlined" color="secondary" size="small">
              Next
            </LinkButton>
          </Stack>
        )}
      </Box>
    </Stack>
  );
}

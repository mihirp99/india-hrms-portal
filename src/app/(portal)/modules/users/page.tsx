import type { Metadata } from "next";
import Alert from "@mui/material/Alert";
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
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { formatDateTimeIST } from "@/lib/format";
import { isAdminRole, ROLES, ROLE_LABELS } from "@/lib/rbac/roles";
import { canManageUsers } from "@/modules/users/rules";
import { canAccessModule } from "@/modules/registry";
import { listUsers, parseUserFilters, USERS_PAGE_SIZE, type UserFilters } from "@/modules/users/queries";
import CreateUserButton from "./CreateUserButton";
import UserRowActions from "./UserRowActions";

export const metadata: Metadata = { title: "User & access management" };

const STATUS_LABEL = { ACTIVE: "Active", LOCKED: "Locked", DEACTIVATED: "Deactivated", DELETED: "Deleted" } as const;
const STATUS_COLOR = { ACTIVE: "success", LOCKED: "warning", DEACTIVATED: "default", DELETED: "error" } as const;

function href(filters: UserFilters, page: number): string {
  const p = new URLSearchParams();
  if (filters.q) p.set("q", filters.q);
  if (filters.role) p.set("role", filters.role);
  if (filters.status) p.set("status", filters.status);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return `/modules/users${qs ? `?${qs}` : ""}`;
}

export default async function UsersPage({ searchParams }: PageProps<"/modules/users">) {
  const admin = await requireModule("users");
  const filters = parseUserFilters(await searchParams);
  const { rows, total, pages, activeAdmins, allUsers } = await listUsers(filters);
  const page = Math.min(filters.page, pages);
  const filtered = Boolean(filters.q || filters.role || filters.status);

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start", justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h4" component="h1">
            User &amp; access management
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 640 }}>
            {admin.role === "IT_ADMIN"
              ? "Create and manage Employee, Reporting Manager and Technical Admin (IT) accounts: set roles, reset passwords, unlock sign-ins, and deactivate or delete access. An Admin manages HR and Finance accounts, and a Super Admin assigns modules. Every change is written to the audit trail."
              : admin.role === "SUPER_ADMIN"
                ? "Create portal accounts, set each person's role and modules, and deactivate or delete access. Delete revokes sign-in and keeps the records. Every change is written to the audit trail."
                : "Create portal accounts, set each person's role, and deactivate or delete access. A Super Admin assigns modules. Delete revokes sign-in and keeps the records. Every change is written to the audit trail."}
          </Typography>
        </Box>
        {canManageUsers(admin.role) && <CreateUserButton actorRole={admin.role} />}
      </Box>

      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
        <Chip label={`${allUsers} accounts`} variant="outlined" />
        <Chip label={`${activeAdmins} active Admin${activeAdmins === 1 ? "" : "s"}`} variant="outlined" color={activeAdmins < 2 ? "warning" : "default"} />
      </Stack>
      {isAdminRole(admin.role) && activeAdmins < 2 && (
        <Alert severity="warning" variant="outlined">
          Only one active Admin exists. Add a second Admin so access can always be managed if one account is unavailable.
        </Alert>
      )}

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box component="form" method="get" action="/modules/users" sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "center" }}>
          <TextField name="q" label="Search name or email" defaultValue={filters.q} size="small" sx={{ minWidth: 240, flex: "1 1 240px" }} />
          <TextField name="role" label="Role" select defaultValue={filters.role} size="small" sx={{ minWidth: 150 }} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
            <option value="">All roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </TextField>
          <TextField name="status" label="Status" select defaultValue={filters.status} size="small" sx={{ minWidth: 160 }} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="LOCKED">Locked</option>
            <option value="DEACTIVATED">Deactivated</option>
            <option value="DELETED">Deleted</option>
          </TextField>
          <Button type="submit" variant="outlined" color="secondary">
            Filter
          </Button>
          {filtered && (
            <LinkButton href="/modules/users" variant="text" color="secondary">
              Clear
            </LinkButton>
          )}
        </Box>
      </Paper>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label="Portal users">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Role</TableCell>
              <TableCell>Modules</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Last sign-in (IST)</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} sx={{ py: 5, textAlign: "center" }}>
                  <Typography sx={{ fontWeight: 600 }}>No users match these filters.</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Try a different search, or clear the filters.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {rows.map((u) => {
              const lockedNow = u.lockedNow;
              return (
                <TableRow key={u.id} hover>
                  <TableCell>
                    <Typography sx={{ fontWeight: 600 }}>{u.name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {u.email}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip size="small" label={ROLE_LABELS[u.role]} />
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">
                      {u.moduleAccessRestricted ? `${u.moduleAccess.filter((row) => canAccessModule(u.role, row.moduleKey)).length} assigned` : "All modules for this role"}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.5 }}>
                      <Chip size="small" variant="outlined" color={STATUS_COLOR[u.status]} label={STATUS_LABEL[u.status]} />
                      {lockedNow && <Chip size="small" variant="outlined" color="warning" label="Sign-in locked" />}
                      {u.mustChangePassword && <Chip size="small" variant="outlined" color="info" label="Temporary password" />}
                    </Stack>
                  </TableCell>
                  <TableCell>{formatDateTimeIST(u.lastLoginAt)}</TableCell>
                  <TableCell align="right">
                    <UserRowActions
                      user={{ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, lockedNow, modules: u.moduleAccessRestricted ? u.moduleAccess.map((row) => row.moduleKey) : null }}
                      isSelf={u.id === admin.id}
                      actorRole={admin.role}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {total === 0 ? "0 users" : `Showing ${(page - 1) * USERS_PAGE_SIZE + 1}-${Math.min(page * USERS_PAGE_SIZE, total)} of ${total}`}
        </Typography>
        {pages > 1 && (
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <LinkButton href={href(filters, page - 1)} disabled={page <= 1} variant="outlined" color="secondary" size="small">
              Previous
            </LinkButton>
            <Typography variant="body2">
              Page {page} of {pages}
            </Typography>
            <LinkButton href={href(filters, page + 1)} disabled={page >= pages} variant="outlined" color="secondary" size="small">
              Next
            </LinkButton>
          </Stack>
        )}
      </Box>
    </Stack>
  );
}

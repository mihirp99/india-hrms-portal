"use client";

import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import LinkIcon from "@mui/icons-material/Link";
import LinkOff from "@mui/icons-material/LinkOff";
import VpnKey from "@mui/icons-material/VpnKey";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type Role } from "@/lib/rbac/roles";
import { createPortalLoginAction, linkPortalUserAction, unlinkPortalUserAction, type EmployeeActionResult } from "@/modules/employees/actions";
import TempPasswordDialog from "../users/TempPasswordDialog";

interface Props {
  employeeId: string;
  name: string;
  workEmail: string;
  hasLogin: boolean;
  exited: boolean;
  assignableRoles: Role[];
  linkable: { id: string; label: string }[];
}

type Dialogs = "create" | "link" | "unlink" | null;

export default function PortalAccessActions({ employeeId, name, workEmail, hasLogin, exited, assignableRoles, linkable }: Props) {
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [role, setRole] = useState<Role>(assignableRoles[0] ?? "STAFF");
  const [userId, setUserId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [credentials, setCredentials] = useState<EmployeeActionResult | null>(null);
  const [busy, startTransition] = useTransition();

  function open(next: Dialogs) {
    setError(null);
    setUserId("");
    setDialog(next);
  }

  function run(task: () => Promise<EmployeeActionResult>) {
    startTransition(async () => {
      const result = await task();
      if (result.error) {
        setError(result.error);
        return;
      }
      setDialog(null);
      if (result.tempPassword) setCredentials(result);
      else setToast(result.message ?? "Saved.");
    });
  }

  return (
    <>
      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1.5 }}>
        {!hasLogin && (
          <>
            <Button variant="contained" startIcon={<VpnKey />} onClick={() => open("create")} disabled={exited}>
              Create portal login
            </Button>
            <Button variant="outlined" color="secondary" startIcon={<LinkIcon />} onClick={() => open("link")}>
              Link existing login
            </Button>
          </>
        )}
        {hasLogin && (
          <Button variant="outlined" color="secondary" startIcon={<LinkOff />} onClick={() => open("unlink")}>
            Unlink login
          </Button>
        )}
      </Stack>

      <Dialog open={dialog === "create"} onClose={() => !busy && setDialog(null)} fullWidth maxWidth="sm" aria-labelledby="create-login-title">
        <DialogTitle id="create-login-title">Create a portal login for {name}</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            {error && (
              <Alert severity="error" role="alert">
                {error}
              </Alert>
            )}
            <TextField label="Login email" value={workEmail} fullWidth disabled helperText="The employee's work email is used as the login." />
            {assignableRoles.length > 1 ? (
              <TextField label="Role" select value={role} onChange={(e) => setRole(e.target.value as Role)} fullWidth slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
                {assignableRoles.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]} - {ROLE_DESCRIPTIONS[r]}
                  </option>
                ))}
              </TextField>
            ) : (
              <TextField label="Role" value={ROLE_LABELS[assignableRoles[0] ?? "STAFF"]} fullWidth disabled helperText="HR creates Staff logins. An Admin can change the role later in User & access management." />
            )}
            <Alert severity="info" variant="outlined">
              A temporary password is created and shown to you once. {name.split(" ")[0]} must choose their own password at first sign-in.
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" disabled={busy} onClick={() => run(() => createPortalLoginAction(employeeId, role))}>
            {busy ? "Creating..." : "Create login"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === "link"} onClose={() => !busy && setDialog(null)} fullWidth maxWidth="sm" aria-labelledby="link-login-title">
        <DialogTitle id="link-login-title">Link an existing login to {name}</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            {error && (
              <Alert severity="error" role="alert">
                {error}
              </Alert>
            )}
            {linkable.length === 0 ? (
              <Alert severity="info" variant="outlined">
                Every active portal login already belongs to an employee. Create a new login instead.
              </Alert>
            ) : (
              <TextField label="Portal login" select value={userId} onChange={(e) => setUserId(e.target.value)} fullWidth slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
                <option value="">Choose a login...</option>
                {linkable.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </TextField>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" disabled={busy || !userId} onClick={() => run(() => linkPortalUserAction(employeeId, userId))}>
            {busy ? "Linking..." : "Link login"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === "unlink"} onClose={() => !busy && setDialog(null)} fullWidth maxWidth="xs">
        <DialogTitle>Unlink the portal login?</DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" role="alert" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <DialogContentText>
            {name} stays an employee, but the login is no longer connected to this record, so approvals can no longer be routed to them. The login itself is not deleted or deactivated.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" color="error" disabled={busy} onClick={() => run(() => unlinkPortalUserAction(employeeId))}>
            {busy ? "Working..." : "Unlink"}
          </Button>
        </DialogActions>
      </Dialog>

      {credentials?.tempPassword && credentials.userName && credentials.userEmail && (
        <TempPasswordDialog title="Portal login created" name={credentials.userName} email={credentials.userEmail} password={credentials.tempPassword} onClose={() => setCredentials(null)} />
      )}
      <Box>
        <Snackbar open={toast !== null} autoHideDuration={6000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
          {toast ? (
            <Alert severity="success" variant="filled" onClose={() => setToast(null)}>
              {toast}
            </Alert>
          ) : undefined}
        </Snackbar>
      </Box>
    </>
  );
}

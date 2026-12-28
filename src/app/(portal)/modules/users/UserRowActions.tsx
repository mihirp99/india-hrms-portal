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
import IconButton from "@mui/material/IconButton";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Snackbar from "@mui/material/Snackbar";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import MoreVert from "@mui/icons-material/MoreVert";
import { ROLE_LABELS, type Role } from "@/lib/rbac/roles";
import { assignableUserRoles, canManageAccount } from "@/modules/users/rules";
import { changeUserRoleAction, resetUserPasswordAction, setUserAccessAction, updateUserModulesAction, type UserActionResult } from "@/modules/users/actions";
import { defaultModuleKeys } from "@/modules/users/modules";
import ModuleChecklist from "./ModuleChecklist";
import TempPasswordDialog from "./TempPasswordDialog";

export interface RowUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: "ACTIVE" | "LOCKED" | "DEACTIVATED" | "DELETED";
  lockedNow: boolean;
  modules: string[] | null;
}

type Pending = "role" | "modules" | "deactivate" | "delete" | "activate" | "clear-lockout" | "reset";
type ConfirmKind = Exclude<Pending, "role" | "modules">;

const COPY: Record<ConfirmKind, { title: string; body: (name: string) => string; confirm: string; danger?: boolean }> = {
  deactivate: { title: "Deactivate this account?", body: (n) => `${n} will no longer be able to sign in. Their records are kept. You can reactivate later.`, confirm: "Deactivate account", danger: true },
  delete: { title: "Delete this user?", body: (n) => `${n} will permanently lose portal access and will not be able to sign in. Their employee records stay in the database. This cannot be undone from User and access management.`, confirm: "Delete user", danger: true },
  activate: { title: "Reactivate this account?", body: (n) => `${n} will be able to sign in again.`, confirm: "Reactivate" },
  "clear-lockout": { title: "Clear the sign-in lock?", body: (n) => `${n} was temporarily locked after too many wrong passwords. They will be able to try again right away.`, confirm: "Unlock now" },
  reset: { title: "Reset the password?", body: (n) => `A new temporary password is created for ${n}. The old password stops working and they must choose a new one at next sign-in.`, confirm: "Reset password", danger: true },
};

export default function UserRowActions({ user, isSelf, actorRole }: { user: RowUser; isSelf: boolean; actorRole: Role }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [role, setRole] = useState<Role>(user.role);
  const [modules, setModules] = useState<string[]>(user.modules ?? defaultModuleKeys(user.role));
  const [busy, startTransition] = useTransition();
  const [toast, setToast] = useState<{ severity: "success" | "error"; text: string } | null>(null);
  const [credentials, setCredentials] = useState<UserActionResult | null>(null);

  if (!canManageAccount(actorRole, user.role)) {
    return (
      <Typography variant="caption" color="text.secondary">
        {ROLE_LABELS[user.role]}
      </Typography>
    );
  }

  if (user.status === "DELETED") {
    return (
      <Typography variant="caption" color="text.secondary">
        Deleted
      </Typography>
    );
  }

  if (isSelf) {
    return (
      <Typography variant="caption" color="text.secondary">
        You
      </Typography>
    );
  }

  function open(kind: Pending) {
    setAnchor(null);
    setRole(user.role);
    setPending(kind);
  }

  function run() {
    const kind = pending;
    if (!kind) return;
    startTransition(async () => {
      const result =
        kind === "role"
          ? await changeUserRoleAction(user.id, role)
          : kind === "modules"
            ? await updateUserModulesAction(user.id, modules)
            : kind === "reset"
              ? await resetUserPasswordAction(user.id)
              : await setUserAccessAction(user.id, kind);
      setPending(null);
      if (result.error) setToast({ severity: "error", text: result.error });
      else if (result.tempPassword) setCredentials(result);
      else setToast({ severity: "success", text: result.message ?? "Saved." });
    });
  }

  return (
    <>
      <IconButton size="small" aria-label={`Actions for ${user.name}`} onClick={(e) => setAnchor(e.currentTarget)}>
        <MoreVert fontSize="small" />
      </IconButton>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        <MenuItem onClick={() => open("role")}>
          <ListItemText>Change role</ListItemText>
        </MenuItem>
        {actorRole === "SUPER_ADMIN" && (
          <MenuItem
            onClick={() => {
              setModules(user.modules ?? defaultModuleKeys(user.role));
              open("modules");
            }}
          >
            <ListItemText>Change modules</ListItemText>
          </MenuItem>
        )}
        <MenuItem onClick={() => open("reset")}>
          <ListItemText>Reset password</ListItemText>
        </MenuItem>
        {user.lockedNow && (
          <MenuItem onClick={() => open("clear-lockout")}>
            <ListItemText>Unlock sign-in</ListItemText>
          </MenuItem>
        )}
        {user.status === "ACTIVE" && (
          <MenuItem onClick={() => open("deactivate")}>
            <ListItemText>Deactivate account</ListItemText>
          </MenuItem>
        )}
        {(user.status === "LOCKED" || user.status === "DEACTIVATED") && (
          <MenuItem onClick={() => open("activate")}>
            <ListItemText>Reactivate</ListItemText>
          </MenuItem>
        )}
        <MenuItem onClick={() => open("delete")}>
          <ListItemText>Delete user</ListItemText>
        </MenuItem>
      </Menu>

      <Dialog open={pending !== null} onClose={() => !busy && setPending(null)} fullWidth maxWidth={pending === "role" ? "sm" : "xs"}>
        {pending === "modules" ? (
          <>
            <DialogTitle>Modules for {user.name}</DialogTitle>
            <DialogContent>
              <ModuleChecklist role={user.role} selected={modules} onChange={setModules} />
            </DialogContent>
          </>
        ) : pending === "role" ? (
          <>
            <DialogTitle>Change role for {user.name}</DialogTitle>
            <DialogContent>
              <TextField label="Role" select value={role} onChange={(e) => setRole(e.target.value as Role)} fullWidth sx={{ mt: 1 }}>
                {assignableUserRoles(actorRole).map((r) => (
                  <MenuItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </MenuItem>
                ))}
              </TextField>
              <Box sx={{ mt: 2 }}>
                <ModuleChecklist role={role} selected={defaultModuleKeys(role)} readOnly />
              </Box>
              <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
                The new role controls which modules this person can open from their next page load.
              </Alert>
            </DialogContent>
          </>
        ) : pending ? (
          <>
            <DialogTitle>{COPY[pending].title}</DialogTitle>
            <DialogContent>
              <DialogContentText>{COPY[pending].body(user.name)}</DialogContentText>
            </DialogContent>
          </>
        ) : null}
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setPending(null)} color="secondary" disabled={busy}>
            Cancel
          </Button>
          <Button onClick={run} variant="contained" color={pending && pending !== "role" && pending !== "modules" && COPY[pending].danger ? "error" : "primary"} disabled={busy}>
            {busy ? "Working..." : pending === "role" ? "Save role" : pending === "modules" ? "Save modules" : pending ? COPY[pending].confirm : ""}
          </Button>
        </DialogActions>
      </Dialog>

      {credentials?.tempPassword && credentials.userName && credentials.userEmail && (
        <TempPasswordDialog title="New temporary password" name={credentials.userName} email={credentials.userEmail} password={credentials.tempPassword} onClose={() => setCredentials(null)} />
      )}

      <Snackbar open={toast !== null} autoHideDuration={6000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {toast ? (
          <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)}>
            {toast.text}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
}

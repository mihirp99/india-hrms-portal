"use client";

import { useActionState, useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import PersonAdd from "@mui/icons-material/PersonAdd";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type Role } from "@/lib/rbac/roles";
import { assignableUserRoles } from "@/modules/users/rules";
import { createUserAction, type UserActionResult } from "@/modules/users/actions";
import { defaultModuleKeys } from "@/modules/users/modules";
import ModuleChecklist from "./ModuleChecklist";
import TempPasswordDialog from "./TempPasswordDialog";

const initial: UserActionResult = {};

export default function CreateUserButton({ actorRole }: { actorRole: Role }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="contained" startIcon={<PersonAdd />} onClick={() => setOpen(true)}>
        Add user
      </Button>
      {open && <CreateUserDialog actorRole={actorRole} onClose={() => setOpen(false)} />}
    </>
  );
}

function CreateUserDialog({ actorRole, onClose }: { actorRole: Role; onClose: () => void }) {
  const [state, formAction, pending] = useActionState(createUserAction, initial);
  const [role, setRole] = useState<Role>("STAFF");
  const [modules, setModules] = useState<string[]>(() => defaultModuleKeys("STAFF"));

  if (state.ok && state.tempPassword && state.userEmail && state.userName) {
    return <TempPasswordDialog title="Account created" name={state.userName} email={state.userEmail} password={state.tempPassword} onClose={onClose} />;
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" aria-labelledby="create-user-title">
      <form action={formAction} noValidate>
        <DialogTitle id="create-user-title">Add a portal user</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            {state.error && (
              <Alert severity="error" role="alert">
                {state.error}
              </Alert>
            )}
            <TextField name="name" label="Full name" autoFocus required fullWidth />
            <TextField name="email" label="Work email" type="email" required fullWidth />
            <TextField
              name="role"
              label="Role"
              select
              value={role}
              required
              fullWidth
              helperText="Roles can be changed later."
              onChange={(event) => {
                const next = event.target.value as Role;
                setRole(next);
                setModules(defaultModuleKeys(next));
              }}
            >
              {assignableUserRoles(actorRole).map((r) => (
                <MenuItem key={r} value={r}>
                  {ROLE_LABELS[r]} - {ROLE_DESCRIPTIONS[r]}
                </MenuItem>
              ))}
            </TextField>
            {actorRole === "SUPER_ADMIN" ? (
              <ModuleChecklist role={role} selected={modules} onChange={setModules} />
            ) : (
              <Alert severity="info" variant="outlined">
                This account receives the standard modules for the chosen role. A Super Admin can change those modules later.
              </Alert>
            )}
            <Alert severity="info" variant="outlined">
              A temporary password is created and shown to you once. The person must choose their own at first sign-in.
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="secondary">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={pending}>
            {pending ? "Creating..." : "Create account"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

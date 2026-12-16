"use client";

import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import SupervisorAccount from "@mui/icons-material/SupervisorAccount";
import { setReportingManagerAction } from "@/modules/employees/actions";

interface Props {
  employeeId: string;
  name: string;
  currentManagerId: string | null;
  options: { id: string; label: string }[];
}

export default function ChangeManagerButton({ employeeId, name, currentManagerId, options }: Props) {
  const [open, setOpen] = useState(false);
  const [managerId, setManagerId] = useState(currentManagerId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      const result = await setReportingManagerAction(employeeId, managerId || null);
      if (result.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
      setToast(result.message ?? "Saved.");
    });
  }

  return (
    <>
      <Button
        variant="outlined"
        color="secondary"
        startIcon={<SupervisorAccount />}
        onClick={() => {
          setManagerId(currentManagerId ?? "");
          setError(null);
          setOpen(true);
        }}
      >
        {currentManagerId ? "Change reporting manager" : "Set reporting manager"}
      </Button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="sm" aria-labelledby="manager-title">
        <DialogTitle id="manager-title">Reporting manager for {name}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && (
              <Alert severity="error" role="alert">
                {error}
              </Alert>
            )}
            <TextField
              label="Reports to"
              select
              value={managerId}
              onChange={(e) => {
                setManagerId(e.target.value);
                setError(null);
              }}
              fullWidth
              slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
            >
              <option value="">No reporting manager</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </TextField>
            <Alert severity="info" variant="outlined">
              Someone cannot report to themselves or to a person who already reports to them (directly or through others). Leave and other approval requests go to the manager first, then HR, when the manager has a portal login.
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setOpen(false)} color="secondary" disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} variant="contained" disabled={busy}>
            {busy ? "Saving..." : "Save"}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast !== null} autoHideDuration={6000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {toast ? (
          <Alert severity="success" variant="filled" onClose={() => setToast(null)}>
            {toast}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
}

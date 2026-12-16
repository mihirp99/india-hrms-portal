"use client";

import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import SwapHoriz from "@mui/icons-material/SwapHoriz";
import { changeEmployeeStatusAction } from "@/modules/employees/actions";
import { STATUS_TRANSITIONS } from "@/modules/employees/rules";
import { STATUS_LABELS, type EmployeeStatus } from "@/modules/employees/schema";

interface Props {
  employeeId: string;
  name: string;
  status: EmployeeStatus;
  /** An active portal login is linked, so "also deactivate the login" makes sense when exiting. */
  hasActiveLogin: boolean;
}

export default function StatusChangeButton({ employeeId, name, status, hasActiveLogin }: Props) {
  const [open, setOpen] = useState(false);
  const targets = STATUS_TRANSITIONS[status];
  const [target, setTarget] = useState<EmployeeStatus>(targets[0]);
  const [leaving, setLeaving] = useState("");
  const [deactivate, setDeactivate] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  function show() {
    setTarget(targets[0]);
    setLeaving("");
    setDeactivate(true);
    setError(null);
    setOpen(true);
  }

  function confirm() {
    startTransition(async () => {
      const result = await changeEmployeeStatusAction(employeeId, { status: target, dateOfLeaving: leaving, deactivateLogin: target === "EXITED" && hasActiveLogin && deactivate });
      if (result.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
      setToast(result.message ?? "Status updated.");
    });
  }

  const needsDate = target === "EXITED" || target === "ON_NOTICE";

  return (
    <>
      <Button variant="outlined" color="secondary" startIcon={<SwapHoriz />} onClick={show}>
        Change status
      </Button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="sm" aria-labelledby="status-title">
        <DialogTitle id="status-title">Change status of {name}</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            {error && (
              <Alert severity="error" role="alert">
                {error}
              </Alert>
            )}
            <TextField
              label="New status"
              select
              value={target}
              onChange={(e) => {
                setTarget(e.target.value as EmployeeStatus);
                setError(null);
              }}
              fullWidth
              slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
            >
              {targets.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </TextField>
            {needsDate && (
              <TextField
                label={target === "EXITED" ? "Last working day" : "Expected last working day (optional)"}
                type="date"
                value={leaving}
                onChange={(e) => setLeaving(e.target.value)}
                required={target === "EXITED"}
                fullWidth
                slotProps={{ inputLabel: { shrink: true } }}
              />
            )}
            {target === "EXITED" && hasActiveLogin && (
              <FormControlLabel control={<Checkbox checked={deactivate} onChange={(e) => setDeactivate(e.target.checked)} />} label="Also deactivate their portal login" />
            )}
            <DialogContentText>
              {target === "EXITED"
                ? `${name} will be marked as exited. Their record and history are kept. Someone who still has direct reports cannot be exited until those people have a new manager. You can reinstate them later if this was a mistake.`
                : target === "ON_NOTICE"
                  ? `${name} will be marked as serving notice. Nothing else changes until you mark them as exited.`
                  : `${name} will be marked as an active employee again and the leaving date is cleared.`}
            </DialogContentText>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setOpen(false)} color="secondary" disabled={busy}>
            Cancel
          </Button>
          <Button onClick={confirm} variant="contained" color={target === "EXITED" ? "error" : "primary"} disabled={busy}>
            {busy ? "Saving..." : `Mark as ${STATUS_LABELS[target].toLowerCase()}`}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast !== null} autoHideDuration={8000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {toast ? (
          <Alert severity="success" variant="filled" onClose={() => setToast(null)}>
            {toast}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
}

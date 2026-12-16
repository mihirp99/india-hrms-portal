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
import CheckCircle from "@mui/icons-material/CheckCircle";
import { updateTaskAction } from "@/modules/onboarding/actions";
import { NOTE_MAX, type TaskStatus } from "@/modules/onboarding/rules";

interface Props {
  taskId: string;
  title: string;
  status: TaskStatus;
  isRequired: boolean;
  /** Admin and HR only (the server checks it again). */
  canReopen: boolean;
}

type Mode = "done" | "skip" | "reopen" | null;

/** Mark done / Skip (with a reason) / Reopen for one task. The server decides whether the person is allowed. */
export default function TaskActions({ taskId, title, status, isRequired, canReopen }: Props) {
  const [mode, setMode] = useState<Mode>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  function open(next: Mode) {
    setNote("");
    setError(null);
    setMode(next);
  }

  function submit() {
    if (!mode) return;
    startTransition(async () => {
      const result = await updateTaskAction(taskId, mode, note);
      if (result.error) {
        setError(result.error);
        return;
      }
      setMode(null);
      setToast(result.message ?? "Saved.");
    });
  }

  const skipping = mode === "skip";
  const heading = mode === "done" ? "Mark this task done" : mode === "skip" ? "Skip this task" : "Reopen this task";

  return (
    <>
      <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
        {status === "PENDING" && (
          <>
            <Button size="small" variant="contained" startIcon={<CheckCircle />} onClick={() => open("done")} aria-label={`Mark done: ${title}`}>
              Mark done
            </Button>
            {!isRequired && (
              <Button size="small" variant="outlined" color="secondary" onClick={() => open("skip")} aria-label={`Skip: ${title}`}>
                Skip
              </Button>
            )}
          </>
        )}
        {status !== "PENDING" && canReopen && (
          <Button size="small" variant="text" color="secondary" onClick={() => open("reopen")} aria-label={`Reopen: ${title}`}>
            Reopen
          </Button>
        )}
      </Stack>

      <Dialog open={mode !== null} onClose={() => !busy && setMode(null)} fullWidth maxWidth="sm" aria-labelledby={`task-dialog-${taskId}`}>
        <DialogTitle id={`task-dialog-${taskId}`}>{heading}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            <DialogContentText sx={{ fontWeight: 600, color: "text.primary" }}>{title}</DialogContentText>
            {error && (
              <Alert severity="error" role="alert">
                {error}
              </Alert>
            )}
            {mode === "reopen" ? (
              <DialogContentText>The task goes back to the to-do list and the onboarding progress goes down. Add a note if you want to explain why.</DialogContentText>
            ) : null}
            <TextField
              label={skipping ? "Why is it skipped?" : "Note (optional)"}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              required={skipping}
              multiline
              minRows={2}
              fullWidth
              autoFocus
              slotProps={{ htmlInput: { maxLength: NOTE_MAX } }}
              helperText={skipping ? "Only optional tasks can be skipped. A short reason is kept with the task." : `Up to ${NOTE_MAX} characters. Visible to HR and Admin.`}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setMode(null)} color="secondary" disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" onClick={submit} disabled={busy || (skipping && note.trim().length < 3)}>
            {busy ? "Saving..." : mode === "done" ? "Mark done" : mode === "skip" ? "Skip task" : "Reopen task"}
          </Button>
        </DialogActions>
      </Dialog>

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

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
import Done from "@mui/icons-material/Done";
import { cancelOnboardingAction, completeOnboardingAction, reopenOnboardingAction } from "@/modules/onboarding/actions";
import { CANCEL_REASON_MAX, CANCEL_REASON_MIN, type OnboardingStatus } from "@/modules/onboarding/rules";

interface Props {
  onboardingId: string;
  name: string;
  status: OnboardingStatus;
  requiredPending: number;
  optionalPending: number;
  hasTasks: boolean;
}

type Dialogs = "complete" | "cancel" | null;

export default function OnboardingActions({ onboardingId, name, status, requiredPending, optionalPending, hasTasks }: Props) {
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  const open = status === "NOT_STARTED" || status === "IN_PROGRESS";
  const canComplete = open && hasTasks && requiredPending === 0;

  function run(task: () => Promise<{ error?: string; message?: string }>) {
    startTransition(async () => {
      const result = await task();
      if (result.error) {
        setError(result.error);
        return;
      }
      setDialog(null);
      setToast(result.message ?? "Saved.");
    });
  }

  function openDialog(next: Dialogs) {
    setError(null);
    setReason("");
    setDialog(next);
  }

  return (
    <>
      <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
        {open && (
          <>
            <Button variant="contained" color="success" startIcon={<Done />} disabled={!canComplete} onClick={() => openDialog("complete")} aria-describedby={canComplete ? undefined : "complete-hint"}>
              Complete onboarding
            </Button>
            <Button variant="outlined" color="error" onClick={() => openDialog("cancel")}>
              Cancel onboarding
            </Button>
          </>
        )}
        {status === "CANCELLED" && (
          <Button variant="outlined" color="secondary" disabled={busy} onClick={() => run(() => reopenOnboardingAction(onboardingId))}>
            {busy ? "Working..." : "Reopen onboarding"}
          </Button>
        )}
      </Stack>
      {open && !canComplete && (
        <Box id="complete-hint" sx={{ mt: 1 }}>
          <CompleteHint requiredPending={requiredPending} hasTasks={hasTasks} />
        </Box>
      )}

      <Dialog open={dialog === "complete"} onClose={() => !busy && setDialog(null)} fullWidth maxWidth="xs" aria-labelledby="complete-title">
        <DialogTitle id="complete-title">Complete the onboarding of {name}?</DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" role="alert" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <DialogContentText>
            Every required task is done.{" "}
            {optionalPending > 0 ? `${optionalPending} optional ${optionalPending === 1 ? "task is" : "tasks are"} still open and will be closed as skipped. ` : ""}
            Tasks can no longer be changed afterwards, and HR is told that the onboarding is complete.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
            Not yet
          </Button>
          <Button variant="contained" color="success" disabled={busy} onClick={() => run(() => completeOnboardingAction(onboardingId))}>
            {busy ? "Completing..." : "Complete onboarding"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === "cancel"} onClose={() => !busy && setDialog(null)} fullWidth maxWidth="sm" aria-labelledby="cancel-title">
        <DialogTitle id="cancel-title">Cancel the onboarding of {name}?</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            {error && (
              <Alert severity="error" role="alert">
                {error}
              </Alert>
            )}
            <DialogContentText>The checklist is closed and its tasks disappear from everybody&apos;s task list. The employee record is not changed. You can reopen a cancelled onboarding later.</DialogContentText>
            <TextField
              label="Reason for cancelling"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              multiline
              minRows={2}
              fullWidth
              autoFocus
              slotProps={{ htmlInput: { maxLength: CANCEL_REASON_MAX } }}
              helperText="For example: the offer was withdrawn, or the joining date moved to next year."
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
            Keep onboarding
          </Button>
          <Button variant="contained" color="error" disabled={busy || reason.trim().length < CANCEL_REASON_MIN} onClick={() => run(() => cancelOnboardingAction(onboardingId, reason))}>
            {busy ? "Cancelling..." : "Cancel onboarding"}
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

function CompleteHint({ requiredPending, hasTasks }: { requiredPending: number; hasTasks: boolean }) {
  return (
    <Alert severity="info" variant="outlined" sx={{ py: 0 }}>
      {!hasTasks
        ? "There are no tasks on this onboarding."
        : `Complete is available once every required task is done. ${requiredPending} required ${requiredPending === 1 ? "task is" : "tasks are"} still open (a required task cannot be skipped).`}
    </Alert>
  );
}

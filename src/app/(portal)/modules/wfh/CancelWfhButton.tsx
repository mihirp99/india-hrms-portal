"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Snackbar from "@mui/material/Snackbar";
import TextField from "@mui/material/TextField";
import { cancelWfhAction } from "@/modules/wfh/actions";

interface Props {
  requestId: string;
  label: string;
  reasonRequired: boolean;
  size?: "small" | "medium";
}

export default function CancelWfhButton({ requestId, label, reasonRequired, size = "small" }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const inFlight = useRef(false);

  function submit() {
    if (inFlight.current) return;
    if (reasonRequired && reason.trim().length < 3) {
      setError("Please give a reason. The employee will see it.");
      return;
    }
    inFlight.current = true;
    startTransition(async () => {
      try {
        const result = await cancelWfhAction(requestId, reason);
        if (result.error) {
          setError(result.error);
          return;
        }
        setOpen(false);
        setToast(result.message ?? "Cancelled.");
        router.refresh();
      } finally {
        inFlight.current = false;
      }
    });
  }

  return (
    <>
      <Button
        size={size}
        variant="outlined"
        color="secondary"
        onClick={() => {
          setReason("");
          setError(null);
          setOpen(true);
        }}
        disabled={busy}
        aria-label={`Cancel work from home: ${label}`}
      >
        Cancel request
      </Button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Cancel this request?</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ overflowWrap: "anywhere", mb: 2 }}>{label}. This cannot be undone.</DialogContentText>
          {error && (
            <Alert severity="error" role="alert" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <TextField
            label={reasonRequired ? "Reason (required)" : "Reason (optional)"}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            multiline
            minRows={2}
            fullWidth
            required={reasonRequired}
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setOpen(false)} color="secondary" disabled={busy}>
            Keep request
          </Button>
          <Button onClick={submit} variant="contained" color="error" disabled={busy}>
            {busy ? "Cancelling..." : "Cancel request"}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast !== null} autoHideDuration={5000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" variant="filled" onClose={() => setToast(null)}>
          {toast}
        </Alert>
      </Snackbar>
    </>
  );
}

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
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { cancelApprovalAction, decideApprovalAction } from "@/modules/approvals/actions";

type Mode = "APPROVE" | "REJECT";

interface Props {
  requestId: string;
  title: string;
  isOverride?: boolean;
  size?: "small" | "medium";
  /** Detail page: after deciding, stay on the page (it refreshes). */
}

/** Approve / Reject with a comment dialog. A second click while a request is in flight is ignored. */
export function DecisionButtons({ requestId, title, isOverride = false, size = "small" }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const inFlight = useRef(false);

  function open(next: Mode) {
    setComment("");
    setError(null);
    setMode(next);
  }

  function submit() {
    if (!mode || inFlight.current) return;
    if (mode === "REJECT" && comment.trim().length === 0) {
      setError("Please write a comment explaining why you are rejecting this request.");
      return;
    }
    inFlight.current = true;
    startTransition(async () => {
      try {
        const result = await decideApprovalAction(requestId, mode, comment);
        if (result.error) {
          setError(result.error);
          return;
        }
        setMode(null);
        setToast(result.message ?? "Saved.");
        router.refresh();
      } finally {
        inFlight.current = false;
      }
    });
  }

  const rejecting = mode === "REJECT";

  return (
    <>
      <Stack direction="row" spacing={1}>
        <Button size={size} variant="contained" color="success" onClick={() => open("APPROVE")} disabled={busy} aria-label={`Approve: ${title}`}>
          Approve
        </Button>
        <Button size={size} variant="outlined" color="error" onClick={() => open("REJECT")} disabled={busy} aria-label={`Reject: ${title}`}>
          Reject
        </Button>
      </Stack>

      <Dialog open={mode !== null} onClose={() => !busy && setMode(null)} fullWidth maxWidth="sm" aria-labelledby="decision-title">
        <DialogTitle id="decision-title">{rejecting ? "Reject this request?" : "Approve this request?"}</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2, overflowWrap: "anywhere" }}>
            {rejecting ? `Rejecting "${title}" ends the request. The person who made it will be told and will see your reason.` : `You are approving "${title}".`}
          </DialogContentText>
          {isOverride && (
            <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
              This step is not assigned to you. You are deciding it as an Admin, and it will be recorded as an override.
            </Alert>
          )}
          {error && (
            <Alert severity="error" role="alert" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <TextField
            label={rejecting ? "Reason for rejecting (required)" : "Comment (optional)"}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            multiline
            minRows={3}
            fullWidth
            required={rejecting}
            autoFocus
            slotProps={{ htmlInput: { maxLength: 1000 } }}
            helperText={`${comment.length}/1000`}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setMode(null)} color="secondary" disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} variant="contained" color={rejecting ? "error" : "success"} disabled={busy}>
            {busy ? "Saving..." : rejecting ? "Reject request" : "Approve request"}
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

/** Requester (or Admin) withdraws a pending request, after a confirmation. */
export function CancelRequestButton({ requestId, title, size = "small" }: { requestId: string; title: string; size?: "small" | "medium" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const inFlight = useRef(false);

  function submit() {
    if (inFlight.current) return;
    inFlight.current = true;
    startTransition(async () => {
      try {
        const result = await cancelApprovalAction(requestId);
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
          setError(null);
          setOpen(true);
        }}
        disabled={busy}
        aria-label={`Cancel request: ${title}`}
      >
        Cancel request
      </Button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Cancel this request?</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ overflowWrap: "anywhere" }}>&ldquo;{title}&rdquo; will be withdrawn and nobody needs to decide it any more. This cannot be undone.</DialogContentText>
          {error && (
            <Alert severity="error" role="alert" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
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

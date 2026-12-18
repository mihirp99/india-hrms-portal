"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import TextField from "@mui/material/TextField";
import { cancelRegularisationAction } from "@/modules/regularisation/actions";

export default function CancelRegularisationButton({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const inFlight = useRef(false);

  function submit() {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    start(async () => {
      const result = await cancelRegularisationAction(requestId, reason);
      inFlight.current = false;
      if (result.error) setError(result.error);
      else {
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <>
      <Button size="small" color="secondary" variant="outlined" onClick={() => setOpen(true)}>
        Cancel request
      </Button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Cancel this regularisation?</DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <TextField
            label="Reason (optional)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            fullWidth
            multiline
            minRows={2}
            margin="dense"
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={busy}>
            Keep it
          </Button>
          <Button color="error" variant="contained" onClick={submit} disabled={busy}>
            {busy ? "Cancelling…" : "Cancel request"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

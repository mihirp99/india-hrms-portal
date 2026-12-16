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
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Science from "@mui/icons-material/Science";
import { createSampleApprovalAction } from "@/modules/approvals/actions";

/** Admin-only demo helper: creates a request of the built-in "sample" type so the flow can be tried end to end. */
export default function CreateSampleButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [variant, setVariant] = useState("one");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const inFlight = useRef(false);

  function submit() {
    if (inFlight.current) return;
    inFlight.current = true;
    startTransition(async () => {
      try {
        const result = await createSampleApprovalAction(variant);
        if (result.error || !result.requestId) {
          setError(result.error ?? "Could not create the sample request.");
          return;
        }
        setOpen(false);
        router.push(`/modules/approvals/${result.requestId}`);
      } finally {
        inFlight.current = false;
      }
    });
  }

  return (
    <>
      <Button
        variant="outlined"
        color="secondary"
        startIcon={<Science />}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Create sample approval request
      </Button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="sm" aria-labelledby="sample-title">
        <DialogTitle id="sample-title">Create a sample approval request</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Demo and testing only (Admin). This creates a request from you with no business effect, so you can try the approval flow, the notifications and the emails before leave or work-from-home exist. Sign in as HR (and Finance for the
            two-step version) to decide it.
          </DialogContentText>
          {error && (
            <Alert severity="error" role="alert" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <TextField label="Approval steps" select value={variant} onChange={(e) => setVariant(e.target.value)} fullWidth>
            <MenuItem value="one">One step: HR</MenuItem>
            <MenuItem value="two">Two steps: HR, then Finance</MenuItem>
            <MenuItem value="manager">Reporting manager, then HR (from the Employee master)</MenuItem>
          </TextField>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setOpen(false)} color="secondary" disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} variant="contained" disabled={busy}>
            {busy ? "Creating..." : "Create sample request"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

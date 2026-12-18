"use client";

import { useRef, useState, useTransition } from "react";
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
import Typography from "@mui/material/Typography";
import {
  acknowledgePolicyAction,
  publishPolicyVersionAction,
  setPolicyActiveAction,
  updatePolicyAction,
  uploadPolicyVersionAction,
  type PolicyActionResult,
} from "@/modules/policies/actions";

export default function PolicyDetailActions({
  policyId,
  title,
  description,
  isActive,
  canManage,
  needsAck,
  draftVersionId,
}: {
  policyId: string;
  title: string;
  description: string | null;
  isActive: boolean;
  canManage: boolean;
  needsAck: boolean;
  draftVersionId: string | null;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(title);
  const [editDescription, setEditDescription] = useState(description ?? "");

  function finish(result: PolicyActionResult) {
    if (result.error) {
      setError(result.error);
      return;
    }
    setError(null);
    setEditOpen(false);
    setPublishOpen(false);
    setToast(result.message ?? "Saved.");
    if (fileRef.current) fileRef.current.value = "";
  }

  function onFileChosen(file: File | null) {
    if (!file) return;
    const data = new FormData();
    data.set("file", file);
    startTransition(async () => finish(await uploadPolicyVersionAction(policyId, data)));
  }

  return (
    <Stack spacing={2}>
      {error && (
        <Alert severity="error" role="alert" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
        {needsAck && (
          <Button
            variant="contained"
            disabled={busy}
            onClick={() => startTransition(async () => finish(await acknowledgePolicyAction(policyId)))}
          >
            {busy ? "Saving..." : "I have read and acknowledge"}
          </Button>
        )}

        {canManage && (
          <>
            <Button
              variant="outlined"
              color="secondary"
              disabled={busy}
              onClick={() => {
                setEditTitle(title);
                setEditDescription(description ?? "");
                setError(null);
                setEditOpen(true);
              }}
            >
              Edit details
            </Button>
            <Button variant="outlined" color="secondary" disabled={busy} onClick={() => fileRef.current?.click()}>
              Upload PDF version
            </Button>
            <Box component="input" ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => onFileChosen(e.target.files?.[0] ?? null)} />
            {draftVersionId && (
              <Button
                variant="contained"
                color="primary"
                disabled={busy}
                onClick={() => {
                  setError(null);
                  setPublishOpen(true);
                }}
              >
                Publish draft
              </Button>
            )}
            <Button
              variant="outlined"
              color={isActive ? "error" : "secondary"}
              disabled={busy}
              onClick={() => startTransition(async () => finish(await setPolicyActiveAction(policyId, !isActive)))}
            >
              {isActive ? "Deactivate" : "Activate"}
            </Button>
          </>
        )}
      </Stack>

      {canManage && (
        <Typography variant="body2" color="text.secondary">
          Upload a PDF (10 MB or less). New versions start as drafts; publish when everyone should acknowledge them.
        </Typography>
      )}

      <Dialog open={editOpen} onClose={() => !busy && setEditOpen(false)} fullWidth maxWidth="sm" aria-labelledby="edit-policy-title">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => finish(await updatePolicyAction(policyId, { title: editTitle, description: editDescription })));
          }}
          noValidate
        >
          <DialogTitle id="edit-policy-title">Edit policy</DialogTitle>
          <DialogContent>
            <Stack spacing={2.5} sx={{ pt: 1 }}>
              {error && (
                <Alert severity="error" role="alert">
                  {error}
                </Alert>
              )}
              <TextField label="Title" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required fullWidth autoFocus slotProps={{ htmlInput: { maxLength: 160 } }} />
              <TextField
                label="Short description (optional)"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                fullWidth
                multiline
                minRows={2}
                slotProps={{ htmlInput: { maxLength: 500 } }}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setEditOpen(false)} color="secondary" disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={busy}>
              {busy ? "Saving..." : "Save"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog open={publishOpen} onClose={() => !busy && setPublishOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Publish this draft?</DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" role="alert" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <DialogContentText>
            Everyone with an active login will be asked to acknowledge the new version. Older acknowledgments stay on record but no longer count as done.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setPublishOpen(false)} color="secondary" disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disabled={busy || !draftVersionId}
            onClick={() => startTransition(async () => finish(await publishPolicyVersionAction(draftVersionId!)))}
          >
            {busy ? "Publishing..." : "Publish"}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={toast !== null} autoHideDuration={5000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" variant="filled" onClose={() => setToast(null)}>
          {toast}
        </Alert>
      </Snackbar>
    </Stack>
  );
}

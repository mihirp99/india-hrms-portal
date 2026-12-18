"use client";

import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Add from "@mui/icons-material/Add";
import { deleteAnnouncementAction, saveAnnouncementAction } from "@/modules/announcements/actions";

export interface AnnouncementView {
  id: string;
  title: string;
  body: string;
  isPinned: boolean;
  isPublished: boolean;
  whenLabel: string;
  authorName: string;
}

type DialogState = { type: "edit"; item: AnnouncementView | null } | { type: "delete"; item: AnnouncementView } | null;

export default function AnnouncementManager({ items, canManage }: { items: AnnouncementView[]; canManage: boolean }) {
  const [dialog, setDialog] = useState<DialogState>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  function openEdit(item: AnnouncementView | null) {
    setTitle(item?.title ?? "");
    setBody(item?.body ?? "");
    setIsPinned(item?.isPinned ?? false);
    setIsPublished(item?.isPublished ?? true);
    setError(null);
    setDialog({ type: "edit", item });
  }

  function save() {
    if (dialog?.type !== "edit") return;
    startTransition(async () => {
      const result = await saveAnnouncementAction(dialog.item?.id ?? null, { title, body, isPinned, isPublished });
      if (result.error) {
        setError(result.error);
        return;
      }
      setDialog(null);
      setToast(result.message ?? "Saved.");
    });
  }

  function remove() {
    if (dialog?.type !== "delete") return;
    startTransition(async () => {
      const result = await deleteAnnouncementAction(dialog.item.id);
      if (result.error) {
        setError(result.error);
        return;
      }
      setDialog(null);
      setToast(result.message ?? "Deleted.");
    });
  }

  return (
    <>
      {canManage && (
        <Box>
          <Button variant="contained" startIcon={<Add />} onClick={() => openEdit(null)}>
            Post announcement
          </Button>
        </Box>
      )}

      {items.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>No announcements yet.</Typography>
          <Typography variant="body2" color="text.secondary">
            {canManage ? "Post a notice and everyone signed in will see it." : "When HR posts a notice, it will appear here."}
          </Typography>
        </Paper>
      ) : (
        <Stack spacing={2}>
          {items.map((item) => (
            <Card key={item.id} variant="outlined">
              <CardContent>
                <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap", alignItems: "flex-start" }}>
                  <Typography variant="h6" component="h2" sx={{ overflowWrap: "anywhere" }}>
                    {item.title}
                  </Typography>
                  <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
                    {item.isPinned && <Chip size="small" color="primary" label="Pinned" />}
                    {canManage && !item.isPublished && <Chip size="small" label="Hidden" />}
                  </Box>
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  {item.authorName} · {item.whenLabel}
                </Typography>
                <Typography sx={{ mt: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.body}</Typography>
                {canManage && (
                  <Box sx={{ mt: 1.5, display: "flex", gap: 1, flexWrap: "wrap" }}>
                    <Button size="small" variant="outlined" color="secondary" onClick={() => openEdit(item)}>
                      Edit
                    </Button>
                    <Button size="small" variant="outlined" color="secondary" onClick={() => { setError(null); setDialog({ type: "delete", item }); }}>
                      Delete
                    </Button>
                  </Box>
                )}
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}

      <Dialog open={dialog?.type === "edit"} onClose={() => !busy && setDialog(null)} fullWidth maxWidth="sm">
        <DialogTitle>{dialog?.type === "edit" && dialog.item ? "Edit announcement" : "Post announcement"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {error && (
              <Alert severity="error" role="alert">
                {error}
              </Alert>
            )}
            <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} fullWidth required slotProps={{ htmlInput: { maxLength: 120 } }} />
            <TextField label="Notice" value={body} onChange={(e) => setBody(e.target.value)} fullWidth required multiline minRows={4} slotProps={{ htmlInput: { maxLength: 4000 } }} />
            <FormControlLabel control={<Checkbox checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} />} label="Pin to the top" />
            <FormControlLabel control={<Checkbox checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} />} label="Visible to everyone" />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} variant="contained" disabled={busy}>
            {busy ? "Saving..." : "Save"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog?.type === "delete"} onClose={() => !busy && setDialog(null)} fullWidth maxWidth="xs">
        <DialogTitle>Delete this announcement?</DialogTitle>
        <DialogContent>
          <DialogContentText>{dialog?.type === "delete" ? dialog.item.title : ""}. This cannot be undone.</DialogContentText>
          {error && (
            <Alert severity="error" role="alert" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
            Keep it
          </Button>
          <Button onClick={remove} variant="contained" color="error" disabled={busy}>
            {busy ? "Deleting..." : "Delete"}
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

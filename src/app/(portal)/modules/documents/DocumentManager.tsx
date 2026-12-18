"use client";

import { useRef, useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Select from "@mui/material/Select";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Add from "@mui/icons-material/Add";
import {
  createDocumentAction,
  deleteDocumentAction,
  replaceDocumentFileAction,
  setDocumentActiveAction,
  updateDocumentAction,
  type DocumentActionResult,
} from "@/modules/documents/actions";
import type { DocumentListItem } from "@/modules/documents/queries";
import {
  CATEGORY_LABELS,
  DOCUMENT_ACCEPT,
  DOCUMENT_CATEGORIES,
  DOCUMENT_VISIBILITIES,
  VISIBILITY_LABELS,
  type DocumentCategory,
  type DocumentListFilter,
  type DocumentVisibility,
} from "@/modules/documents/schema";

type Dialogs =
  | { type: "create" }
  | { type: "edit"; item: DocumentListItem }
  | { type: "replace"; item: DocumentListItem }
  | { type: "delete"; item: DocumentListItem }
  | null;

export default function DocumentManager({
  items,
  canManage,
  filter,
}: {
  items: DocumentListItem[];
  canManage: boolean;
  filter: DocumentListFilter;
}) {
  const replaceRef = useRef<HTMLInputElement>(null);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<DocumentCategory>("FORM");
  const [visibility, setVisibility] = useState<DocumentVisibility>("EVERYONE");
  const [file, setFile] = useState<File | null>(null);

  function finish(result: DocumentActionResult) {
    if (result.error) {
      setError(result.error);
      return;
    }
    setDialog(null);
    setError(null);
    setToast(result.message ?? "Saved.");
    setFile(null);
  }

  function openCreate() {
    setError(null);
    setTitle("");
    setDescription("");
    setCategory("FORM");
    setVisibility("EVERYONE");
    setFile(null);
    setDialog({ type: "create" });
  }

  function openEdit(item: DocumentListItem) {
    setError(null);
    setTitle(item.title);
    setDescription(item.description ?? "");
    setCategory(item.category);
    setVisibility(item.visibility);
    setDialog({ type: "edit", item });
  }

  const emptyTitle = filter === "forms" ? "No forms yet" : "No documents yet";
  const emptyBody = canManage
    ? "Upload a form or HR file so people can download it."
    : "HR has not published any documents you can download yet.";

  return (
    <Stack spacing={2}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {items.length === 0 ? emptyTitle : `${items.length} ${items.length === 1 ? "document" : "documents"}`}
        </Typography>
        {canManage && (
          <Button variant="contained" startIcon={<Add />} onClick={openCreate}>
            Upload document
          </Button>
        )}
      </Box>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label="HR documents" sx={{ minWidth: 860 }}>
          <TableHead>
            <TableRow>
              <TableCell>Document</TableCell>
              <TableCell>Category</TableCell>
              <TableCell>Who can download</TableCell>
              <TableCell>File</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} sx={{ py: 5, textAlign: "center" }}>
                  <Typography sx={{ fontWeight: 600 }}>{emptyTitle}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {emptyBody}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {items.map((item) => (
              <TableRow key={item.id} hover>
                <TableCell sx={{ maxWidth: 280 }}>
                  <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{item.title}</Typography>
                  {item.description && (
                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                      {item.description}
                    </Typography>
                  )}
                  {!item.isActive && <Chip size="small" label="Hidden" sx={{ mt: 0.5 }} />}
                </TableCell>
                <TableCell>{item.categoryLabel}</TableCell>
                <TableCell>{item.visibilityLabel}</TableCell>
                <TableCell sx={{ whiteSpace: "nowrap", minWidth: 180 }}>
                  {item.originalFileName}
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                    {item.byteSizeLabel}
                  </Typography>
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: "nowrap", minWidth: 280 }}>
                  <Button component="a" href={`/api/documents/${item.id}/file`} size="small" color="secondary">
                    Download
                  </Button>
                  {canManage && (
                    <>
                      <Button size="small" onClick={() => openEdit(item)} aria-label={`Edit ${item.title}`}>
                        Edit
                      </Button>
                      <Button
                        size="small"
                        onClick={() => {
                          setError(null);
                          setFile(null);
                          setDialog({ type: "replace", item });
                        }}
                      >
                        Replace file
                      </Button>
                      <Button
                        size="small"
                        onClick={() => startTransition(async () => finish(await setDocumentActiveAction(item.id, !item.isActive)))}
                      >
                        {item.isActive ? "Hide" : "Show"}
                      </Button>
                      <Button size="small" color="error" onClick={() => { setError(null); setDialog({ type: "delete", item }); }}>
                        Delete
                      </Button>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {(dialog?.type === "create" || dialog?.type === "edit") && (
        <Dialog open onClose={() => !busy && setDialog(null)} fullWidth maxWidth="sm" aria-labelledby="document-edit-title">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                if (dialog.type === "create") {
                  const data = new FormData();
                  data.set("title", title);
                  data.set("description", description);
                  data.set("category", category);
                  data.set("visibility", visibility);
                  if (file) data.set("file", file);
                  finish(await createDocumentAction(data));
                } else {
                  finish(await updateDocumentAction(dialog.item.id, { title, description, category, visibility }));
                }
              });
            }}
            noValidate
          >
            <DialogTitle id="document-edit-title">{dialog.type === "create" ? "Upload document" : "Edit document"}</DialogTitle>
            <DialogContent>
              <Stack spacing={2.5} sx={{ pt: 1 }}>
                {error && (
                  <Alert severity="error" role="alert">
                    {error}
                  </Alert>
                )}
                <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} required fullWidth autoFocus slotProps={{ htmlInput: { maxLength: 160 } }} />
                <TextField
                  label="Short description (optional)"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  fullWidth
                  multiline
                  minRows={2}
                  slotProps={{ htmlInput: { maxLength: 500 } }}
                />
                <FormControl fullWidth>
                  <InputLabel id="document-category-label">Category</InputLabel>
                  <Select labelId="document-category-label" label="Category" value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)}>
                    {DOCUMENT_CATEGORIES.map((c) => (
                      <MenuItem key={c} value={c}>
                        {CATEGORY_LABELS[c]}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel id="document-visibility-label">Who can download</InputLabel>
                  <Select
                    labelId="document-visibility-label"
                    label="Who can download"
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as DocumentVisibility)}
                  >
                    {DOCUMENT_VISIBILITIES.map((v) => (
                      <MenuItem key={v} value={v}>
                        {VISIBILITY_LABELS[v]}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                {dialog.type === "create" && (
                  <Button variant="outlined" color="secondary" component="label">
                    {file ? file.name : "Choose file (PDF, Word or Excel, 10 MB or less)"}
                    <input hidden type="file" accept={DOCUMENT_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                  </Button>
                )}
              </Stack>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" variant="contained" disabled={busy}>
                {busy ? "Saving..." : dialog.type === "create" ? "Upload" : "Save"}
              </Button>
            </DialogActions>
          </form>
        </Dialog>
      )}

      {dialog?.type === "replace" && (
        <Dialog open onClose={() => !busy && setDialog(null)} fullWidth maxWidth="xs">
          <DialogTitle>Replace file for {dialog.item.title}?</DialogTitle>
          <DialogContent>
            {error && (
              <Alert severity="error" role="alert" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}
            <DialogContentText sx={{ mb: 2 }}>The current file will be replaced. The title and access rule stay the same.</DialogContentText>
            <Button variant="outlined" color="secondary" component="label">
              {file ? file.name : "Choose replacement file"}
              <input
                hidden
                ref={replaceRef}
                type="file"
                accept={DOCUMENT_ACCEPT}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </Button>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="contained"
              disabled={busy || !file}
              onClick={() =>
                startTransition(async () => {
                  const data = new FormData();
                  if (file) data.set("file", file);
                  finish(await replaceDocumentFileAction(dialog.item.id, data));
                })
              }
            >
              {busy ? "Saving..." : "Replace"}
            </Button>
          </DialogActions>
        </Dialog>
      )}

      {dialog?.type === "delete" && (
        <Dialog open onClose={() => !busy && setDialog(null)} fullWidth maxWidth="xs">
          <DialogTitle>Delete {dialog.item.title}?</DialogTitle>
          <DialogContent>
            {error && (
              <Alert severity="error" role="alert" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}
            <DialogContentText>The file will be removed from the library. People will no longer be able to download it.</DialogContentText>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
              Cancel
            </Button>
            <Button variant="contained" color="error" disabled={busy} onClick={() => startTransition(async () => finish(await deleteDocumentAction(dialog.item.id)))}>
              {busy ? "Deleting..." : "Delete"}
            </Button>
          </DialogActions>
        </Dialog>
      )}

      <Snackbar open={toast !== null} autoHideDuration={5000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" variant="filled" onClose={() => setToast(null)}>
          {toast}
        </Alert>
      </Snackbar>
    </Stack>
  );
}

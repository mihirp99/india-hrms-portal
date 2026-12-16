"use client";

import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Paper from "@mui/material/Paper";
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
import { deleteMasterAction, saveMasterAction, setMasterActiveAction, type MasterActionResult } from "@/modules/org-masters/actions";
import { MASTER_LABELS, type MasterKind } from "@/modules/org-masters/schema";

export interface MasterItem {
  id: string;
  name: string;
  code: string | null;
  address: string | null;
  isActive: boolean;
  employeeCount: number;
}

type Dialogs = { type: "edit"; item: MasterItem | null } | { type: "deactivate"; item: MasterItem } | { type: "delete"; item: MasterItem } | null;

export default function MasterManager({ kind, items }: { kind: MasterKind; items: MasterItem[] }) {
  const labels = MASTER_LABELS[kind];
  const lower = labels.singular.toLowerCase();
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ severity: "success" | "error"; text: string } | null>(null);

  function finish(result: MasterActionResult) {
    if (result.error) {
      setError(result.error);
      return;
    }
    setDialog(null);
    setError(null);
    setToast({ severity: "success", text: result.message ?? "Saved." });
  }

  function open(next: Dialogs) {
    setError(null);
    setDialog(next);
  }

  function save(formData: FormData) {
    const item = dialog?.type === "edit" ? dialog.item : null;
    startTransition(async () => finish(await saveMasterAction(kind, item?.id ?? null, formData)));
  }

  function toggle(item: MasterItem, active: boolean) {
    startTransition(async () => {
      const result = await setMasterActiveAction(kind, item.id, active);
      if (result.error) setToast({ severity: "error", text: result.error });
      else finish(result);
    });
  }

  return (
    <Stack spacing={2}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {items.length === 0 ? `No ${labels.plural.toLowerCase()} yet.` : `${items.length} ${items.length === 1 ? lower : labels.plural.toLowerCase()}`}
        </Typography>
        <Button variant="contained" startIcon={<Add />} onClick={() => open({ type: "edit", item: null })}>
          Add {lower}
        </Button>
      </Box>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={labels.plural}>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              {labels.hasCode ? <TableCell>Code</TableCell> : <TableCell>Address</TableCell>}
              <TableCell>Status</TableCell>
              <TableCell align="right">Employees</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} sx={{ py: 5, textAlign: "center" }}>
                  <Typography sx={{ fontWeight: 600 }}>No {labels.plural.toLowerCase()} added yet.</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Add the first {lower}: employees can only be created once at least one department, designation and location exists.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {items.map((item) => (
              <TableRow key={item.id} hover sx={{ opacity: item.isActive ? 1 : 0.7 }}>
                <TableCell sx={{ fontWeight: 600 }}>{item.name}</TableCell>
                <TableCell sx={{ maxWidth: 320, overflowWrap: "anywhere" }}>
                  {labels.hasCode ? <Typography component="span" sx={{ fontFamily: "ui-monospace, Menlo, Consolas, monospace" }}>{item.code}</Typography> : item.address ?? <Typography component="span" color="text.secondary">-</Typography>}
                </TableCell>
                <TableCell>
                  <Chip size="small" variant="outlined" color={item.isActive ? "success" : "default"} label={item.isActive ? "Active" : "Inactive"} />
                </TableCell>
                <TableCell align="right">{item.employeeCount}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                  <Button size="small" onClick={() => open({ type: "edit", item })} aria-label={`Edit ${item.name}`}>
                    Edit
                  </Button>
                  {item.isActive ? (
                    <Button size="small" color="secondary" onClick={() => open({ type: "deactivate", item })} aria-label={`Deactivate ${item.name}`}>
                      Deactivate
                    </Button>
                  ) : (
                    <Button size="small" color="secondary" disabled={busy} onClick={() => toggle(item, true)} aria-label={`Reactivate ${item.name}`}>
                      Reactivate
                    </Button>
                  )}
                  {item.employeeCount === 0 && (
                    <Button size="small" color="error" onClick={() => open({ type: "delete", item })} aria-label={`Delete ${item.name}`}>
                      Delete
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {dialog?.type === "edit" && (
        <Dialog open onClose={() => !busy && setDialog(null)} fullWidth maxWidth="xs" aria-labelledby="master-edit-title">
          <form action={save} noValidate>
            <DialogTitle id="master-edit-title">{dialog.item ? `Edit ${lower}` : `Add ${lower}`}</DialogTitle>
            <DialogContent>
              <Stack spacing={2.5} sx={{ pt: 1 }}>
                {error && (
                  <Alert severity="error" role="alert">
                    {error}
                  </Alert>
                )}
                <TextField name="name" label="Name" defaultValue={dialog.item?.name ?? ""} autoFocus required fullWidth />
                {labels.hasCode ? (
                  <TextField name="code" label="Short code" defaultValue={dialog.item?.code ?? ""} required fullWidth helperText="2 to 10 characters, for example ENG. Letters are made upper case." slotProps={{ htmlInput: { maxLength: 10, style: { textTransform: "uppercase" } } }} />
                ) : (
                  <TextField name="address" label="Address (optional)" defaultValue={dialog.item?.address ?? ""} fullWidth multiline minRows={2} />
                )}
              </Stack>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" variant="contained" disabled={busy}>
                {busy ? "Saving..." : "Save"}
              </Button>
            </DialogActions>
          </form>
        </Dialog>
      )}

      {(dialog?.type === "deactivate" || dialog?.type === "delete") && (
        <Dialog open onClose={() => !busy && setDialog(null)} fullWidth maxWidth="xs">
          <DialogTitle>{dialog.type === "delete" ? `Delete ${dialog.item.name}?` : `Deactivate ${dialog.item.name}?`}</DialogTitle>
          <DialogContent>
            {error && (
              <Alert severity="error" role="alert" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}
            <DialogContentText>
              {dialog.type === "delete"
                ? `This ${lower} is not used by any employee and will be removed for good.`
                : `It will no longer be offered when adding or editing employees.${dialog.item.employeeCount > 0 ? ` The ${dialog.item.employeeCount} employee${dialog.item.employeeCount === 1 ? "" : "s"} who already use it keep it.` : ""} You can reactivate it any time.`}
            </DialogContentText>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="contained"
              color="error"
              disabled={busy}
              onClick={() =>
                startTransition(async () => finish(dialog.type === "delete" ? await deleteMasterAction(kind, dialog.item.id) : await setMasterActiveAction(kind, dialog.item.id, false)))
              }
            >
              {busy ? "Working..." : dialog.type === "delete" ? "Delete" : "Deactivate"}
            </Button>
          </DialogActions>
        </Dialog>
      )}

      <Snackbar open={toast !== null} autoHideDuration={5000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {toast ? (
          <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)}>
            {toast.text}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Stack>
  );
}

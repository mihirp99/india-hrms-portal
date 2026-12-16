"use client";

import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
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
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Add from "@mui/icons-material/Add";
import { deleteHolidayAction, saveHolidayAction, type HolidayActionResult } from "@/modules/holidays/actions";
import { formatHolidayDate } from "@/modules/holidays/schema";

export interface HolidayItem {
  id: string;
  date: string;
  name: string;
  isOptional: boolean;
}

type Dialogs = { type: "edit"; item: HolidayItem | null } | { type: "delete"; item: HolidayItem } | null;

export default function HolidayManager({ year, holidays, canEdit }: { year: number; holidays: HolidayItem[]; canEdit: boolean }) {
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [isOptional, setIsOptional] = useState(false);

  function finish(result: HolidayActionResult) {
    if (result.error) {
      setError(result.error);
      return;
    }
    setDialog(null);
    setError(null);
    setToast(result.message ?? "Saved.");
  }

  function openEdit(item: HolidayItem | null) {
    setError(null);
    setDate(item?.date ?? `${year}-01-01`);
    setName(item?.name ?? "");
    setIsOptional(item?.isOptional ?? false);
    setDialog({ type: "edit", item });
  }

  function save() {
    const item = dialog?.type === "edit" ? dialog.item : null;
    startTransition(async () => finish(await saveHolidayAction(item?.id ?? null, { date, name, isOptional })));
  }

  return (
    <Stack spacing={2}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {holidays.length === 0 ? `No holidays in ${year} yet.` : `${holidays.length} ${holidays.length === 1 ? "holiday" : "holidays"} in ${year}`}
        </Typography>
        {canEdit && (
          <Button variant="contained" startIcon={<Add />} onClick={() => openEdit(null)}>
            Add holiday
          </Button>
        )}
      </Box>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={`Holidays in ${year}`}>
          <TableHead>
            <TableRow>
              <TableCell>Date</TableCell>
              <TableCell>Holiday</TableCell>
              <TableCell>Type</TableCell>
              {canEdit && <TableCell align="right">Actions</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {holidays.length === 0 && (
              <TableRow>
                <TableCell colSpan={canEdit ? 4 : 3} sx={{ py: 5, textAlign: "center" }}>
                  <Typography sx={{ fontWeight: 600 }}>No holidays added for {year}.</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {canEdit ? "Add the company holidays so leave days are counted correctly." : "HR has not published the holidays for this year yet."}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {holidays.map((h) => (
              <TableRow key={h.id} hover>
                <TableCell sx={{ whiteSpace: "nowrap", fontWeight: 600 }}>{formatHolidayDate(h.date)}</TableCell>
                <TableCell sx={{ overflowWrap: "anywhere" }}>{h.name}</TableCell>
                <TableCell>
                  <Chip size="small" variant="outlined" color={h.isOptional ? "default" : "primary"} label={h.isOptional ? "Optional" : "Company holiday"} />
                </TableCell>
                {canEdit && (
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Button size="small" onClick={() => openEdit(h)} aria-label={`Edit ${h.name}`}>
                      Edit
                    </Button>
                    <Button size="small" color="error" onClick={() => { setError(null); setDialog({ type: "delete", item: h }); }} aria-label={`Delete ${h.name}`}>
                      Delete
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {dialog?.type === "edit" && (
        <Dialog open onClose={() => !busy && setDialog(null)} fullWidth maxWidth="xs" aria-labelledby="holiday-edit-title">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
            noValidate
          >
            <DialogTitle id="holiday-edit-title">{dialog.item ? "Edit holiday" : "Add holiday"}</DialogTitle>
            <DialogContent>
              <Stack spacing={2.5} sx={{ pt: 1 }}>
                {error && (
                  <Alert severity="error" role="alert">
                    {error}
                  </Alert>
                )}
                <TextField label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required fullWidth slotProps={{ inputLabel: { shrink: true } }} />
                <TextField label="Holiday name" value={name} onChange={(e) => setName(e.target.value)} required fullWidth autoFocus slotProps={{ htmlInput: { maxLength: 100 } }} />
                <FormControlLabel
                  control={<Checkbox checked={isOptional} onChange={(e) => setIsOptional(e.target.checked)} />}
                  label="Optional holiday (not a day off for everybody; leave days are still counted)"
                />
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

      {dialog?.type === "delete" && (
        <Dialog open onClose={() => !busy && setDialog(null)} fullWidth maxWidth="xs">
          <DialogTitle>Delete {dialog.item.name}?</DialogTitle>
          <DialogContent>
            {error && (
              <Alert severity="error" role="alert" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}
            <DialogContentText>
              The holiday on {formatHolidayDate(dialog.item.date)} will be removed. Leave that was already approved keeps the days it was counted with; new leave over that date will count it as a working day.
            </DialogContentText>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setDialog(null)} color="secondary" disabled={busy}>
              Cancel
            </Button>
            <Button variant="contained" color="error" disabled={busy} onClick={() => startTransition(async () => finish(await deleteHolidayAction(dialog.item.id)))}>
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

"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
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
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { createExampleTypesAction, deleteLeaveTypeAction, saveLeaveTypeAction, setLeaveTypeActiveAction } from "@/modules/leave/actions";
import type { LeaveTypeRow } from "@/modules/leave/queries";
import { GENDER_LABELS, formatDays } from "@/modules/leave/rules";

interface FormState {
  name: string;
  code: string;
  annualQuota: string;
  isPaid: boolean;
  allowHalfDay: boolean;
  carryForwardLimit: string;
  allowNegativeBalance: boolean;
  maxConsecutiveDays: string;
  minNoticeDays: string;
  requiresReasonAlways: boolean;
  attachmentRequiredAfterDays: string;
  countWeekendsAndHolidays: boolean;
  applicableGender: string;
  sortOrder: string;
}

const EMPTY: FormState = {
  name: "",
  code: "",
  annualQuota: "0",
  isPaid: true,
  allowHalfDay: true,
  carryForwardLimit: "0",
  allowNegativeBalance: false,
  maxConsecutiveDays: "",
  minNoticeDays: "0",
  requiresReasonAlways: false,
  attachmentRequiredAfterDays: "",
  countWeekendsAndHolidays: false,
  applicableGender: "",
  sortOrder: "0",
};

function fromRow(t: LeaveTypeRow): FormState {
  return {
    name: t.name,
    code: t.code,
    annualQuota: String(t.annualQuota),
    isPaid: t.isPaid,
    allowHalfDay: t.allowHalfDay,
    carryForwardLimit: String(t.carryForwardLimit),
    allowNegativeBalance: t.allowNegativeBalance,
    maxConsecutiveDays: t.maxConsecutiveDays === null ? "" : String(t.maxConsecutiveDays),
    minNoticeDays: String(t.minNoticeDays),
    requiresReasonAlways: t.requiresReasonAlways,
    attachmentRequiredAfterDays: t.attachmentRequiredAfterDays === null ? "" : String(t.attachmentRequiredAfterDays),
    countWeekendsAndHolidays: t.countWeekendsAndHolidays,
    applicableGender: t.applicableGender ?? "",
    sortOrder: String(t.sortOrder),
  };
}

const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
const optionalNum = (v: string) => (v.trim() === "" ? null : Number(v));

interface Props {
  types: LeaveTypeRow[];
}

export default function LeaveTypeManager({ types }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ id: string | null; usage: number } | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<LeaveTypeRow | null>(null);
  const [busy, startTransition] = useTransition();
  const inFlight = useRef(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  function run(task: () => Promise<{ error?: string; message?: string }>, after?: () => void) {
    if (inFlight.current) return;
    inFlight.current = true;
    startTransition(async () => {
      try {
        const result = await task();
        if (result.error) {
          setError(result.error);
          return;
        }
        after?.();
        setToast(result.message ?? "Done.");
        router.refresh();
      } finally {
        inFlight.current = false;
      }
    });
  }

  function save() {
    setError(null);
    run(
      () =>
        saveLeaveTypeAction(editing?.id ?? null, {
          name: form.name,
          code: form.code,
          annualQuota: num(form.annualQuota),
          isPaid: form.isPaid,
          allowHalfDay: form.allowHalfDay,
          carryForwardLimit: num(form.carryForwardLimit),
          allowNegativeBalance: form.allowNegativeBalance,
          maxConsecutiveDays: optionalNum(form.maxConsecutiveDays),
          minNoticeDays: num(form.minNoticeDays),
          requiresReasonAlways: form.requiresReasonAlways,
          attachmentRequiredAfterDays: optionalNum(form.attachmentRequiredAfterDays),
          countWeekendsAndHolidays: form.countWeekendsAndHolidays,
          applicableGender: form.applicableGender || null,
          sortOrder: num(form.sortOrder),
        }),
      () => setEditing(null),
    );
  }

  function openForm(t: LeaveTypeRow | null) {
    setError(null);
    setForm(t ? fromRow(t) : { ...EMPTY, sortOrder: String((types.at(-1)?.sortOrder ?? 0) + 10) });
    setEditing({ id: t?.id ?? null, usage: t?.usage ?? 0 });
  }

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
        <Button variant="contained" onClick={() => openForm(null)}>
          Add leave type
        </Button>
        <Button variant="outlined" color="secondary" disabled={busy} onClick={() => run(() => createExampleTypesAction())}>
          Add suggested example types
        </Button>
      </Box>

      {types.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>No leave types yet.</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 560, mx: "auto", mt: 0.5 }}>
            Nothing is pre-loaded: every company&apos;s policy is different. Add your own types, or use &ldquo;Add suggested example types&rdquo; to start from Casual 12, Sick 12, Earned 15, Unpaid and Comp-off and then edit them to match your policy.
          </Typography>
        </Paper>
      ) : (
        <>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small" aria-label="Leave types" sx={{ minWidth: 720 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Leave type</TableCell>
                  <TableCell align="right">Yearly quota</TableCell>
                  <TableCell>Rules</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {types.map((t) => (
                  <TableRow key={t.id} hover sx={{ opacity: t.isActive ? 1 : 0.65 }}>
                    <TableCell sx={{ fontWeight: 600 }}>
                      {t.name}
                      <Typography variant="caption" color="text.secondary" component="div">
                        {t.code}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">{formatDays(t.annualQuota)}</TableCell>
                    <TableCell sx={{ maxWidth: 360 }}>
                      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.5 }}>
                        <Chip size="small" variant="outlined" label={t.isPaid ? "Paid" : "Unpaid"} />
                        {!t.allowHalfDay && <Chip size="small" variant="outlined" label="No half days" />}
                        {t.carryForwardLimit > 0 && <Chip size="small" variant="outlined" label={`Carry forward up to ${formatDays(t.carryForwardLimit)}`} />}
                        {t.allowNegativeBalance && <Chip size="small" variant="outlined" label="Can go negative" />}
                        {t.maxConsecutiveDays !== null && <Chip size="small" variant="outlined" label={`Max ${t.maxConsecutiveDays} days at a time`} />}
                        {t.minNoticeDays > 0 && <Chip size="small" variant="outlined" label={`${t.minNoticeDays} days notice`} />}
                        {t.countWeekendsAndHolidays && <Chip size="small" variant="outlined" label="Counts weekends and holidays" />}
                        {t.attachmentRequiredAfterDays !== null && <Chip size="small" variant="outlined" label={`Document after ${t.attachmentRequiredAfterDays} days`} />}
                        {t.requiresReasonAlways && <Chip size="small" variant="outlined" label="Reason required" />}
                        {t.applicableGender && <Chip size="small" variant="outlined" label={`${GENDER_LABELS[t.applicableGender]} only`} />}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Chip size="small" color={t.isActive ? "success" : "default"} variant={t.isActive ? "filled" : "outlined"} label={t.isActive ? "Active" : "Inactive"} />
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      <Button size="small" onClick={() => openForm(t)} aria-label={`Edit ${t.name}`}>
                        Edit
                      </Button>
                      <Button
                        size="small"
                        color="secondary"
                        disabled={busy}
                        onClick={() => run(() => setLeaveTypeActiveAction(t.id, !t.isActive))}
                        aria-label={`${t.isActive ? "Deactivate" : "Reactivate"} ${t.name}`}
                      >
                        {t.isActive ? "Deactivate" : "Reactivate"}
                      </Button>
                      {t.usage === 0 && (
                        <Button
                          size="small"
                          color="error"
                          disabled={busy}
                          onClick={() => {
                            setError(null);
                            setConfirmDelete(t);
                          }}
                          aria-label={`Delete ${t.name}`}
                        >
                          Delete
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Typography variant="caption" color="text.secondary">
            A leave type that has balances or requests can be deactivated but never deleted, so history stays correct. Changing a quota does not change balances already granted; use a balance adjustment for that.
          </Typography>
        </>
      )}

      <Dialog open={editing !== null} onClose={() => !busy && setEditing(null)} fullWidth maxWidth="sm" scroll="paper">
        <DialogTitle>{editing?.id ? "Edit leave type" : "Add leave type"}</DialogTitle>
        <DialogContent dividers>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }} role="alert">
              {error}
            </Alert>
          )}
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" } }}>
            <TextField label="Name" value={form.name} onChange={(e) => set("name", e.target.value)} size="small" required slotProps={{ htmlInput: { maxLength: 60 } }} />
            <TextField label="Short code" value={form.code} onChange={(e) => set("code", e.target.value.toUpperCase())} size="small" required helperText="For example CL" slotProps={{ htmlInput: { maxLength: 10 } }} />
            <TextField label="Days granted per year" type="number" value={form.annualQuota} onChange={(e) => set("annualQuota", e.target.value)} size="small" slotProps={{ htmlInput: { min: 0, step: 0.5 } }} helperText="0 if HR adds days manually, such as comp-off" />
            <TextField label="Carry forward up to (days)" type="number" value={form.carryForwardLimit} onChange={(e) => set("carryForwardLimit", e.target.value)} size="small" slotProps={{ htmlInput: { min: 0, step: 0.5 } }} helperText="0 means unused days lapse" />
            <TextField label="Longest stretch (days)" type="number" value={form.maxConsecutiveDays} onChange={(e) => set("maxConsecutiveDays", e.target.value)} size="small" slotProps={{ htmlInput: { min: 1, step: 1 } }} helperText="Leave empty for no limit" />
            <TextField label="Notice needed (days)" type="number" value={form.minNoticeDays} onChange={(e) => set("minNoticeDays", e.target.value)} size="small" slotProps={{ htmlInput: { min: 0, step: 1 } }} helperText="0 allows same-day requests" />
            <TextField label="Document needed after (days)" type="number" value={form.attachmentRequiredAfterDays} onChange={(e) => set("attachmentRequiredAfterDays", e.target.value)} size="small" slotProps={{ htmlInput: { min: 1, step: 1 } }} helperText="For example a medical certificate. Empty for never" />
            <TextField label="Only for" select value={form.applicableGender} onChange={(e) => set("applicableGender", e.target.value)} size="small" slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
              <option value="">Everyone</option>
              <option value="FEMALE">{GENDER_LABELS.FEMALE} only</option>
              <option value="MALE">{GENDER_LABELS.MALE} only</option>
              <option value="OTHER">{GENDER_LABELS.OTHER} only</option>
            </TextField>
            <TextField label="Display order" type="number" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} size="small" slotProps={{ htmlInput: { min: 0, step: 1 } }} />
          </Box>
          <Stack sx={{ mt: 2 }}>
            <FormControlLabel control={<Switch checked={form.isPaid} onChange={(e) => set("isPaid", e.target.checked)} />} label="Paid leave" />
            <FormControlLabel control={<Switch checked={form.allowHalfDay} onChange={(e) => set("allowHalfDay", e.target.checked)} />} label="Allow half days" />
            <FormControlLabel control={<Switch checked={form.allowNegativeBalance} onChange={(e) => set("allowNegativeBalance", e.target.checked)} />} label="Allow going below zero (for example unpaid leave)" />
            <FormControlLabel control={<Switch checked={form.countWeekendsAndHolidays} onChange={(e) => set("countWeekendsAndHolidays", e.target.checked)} />} label="Count weekly offs and holidays inside the leave" />
            <FormControlLabel control={<Switch checked={form.requiresReasonAlways} onChange={(e) => set("requiresReasonAlways", e.target.checked)} />} label="Always ask for a reason" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(null)} disabled={busy} color="secondary">
            Close
          </Button>
          <Button onClick={save} disabled={busy} variant="contained">
            {busy ? "Saving..." : "Save leave type"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={confirmDelete !== null} onClose={() => !busy && setConfirmDelete(null)} fullWidth maxWidth="xs">
        <DialogTitle>Delete {confirmDelete?.name}?</DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }} role="alert">
              {error}
            </Alert>
          )}
          <DialogContentText>Nobody has used this leave type, so it can be removed. This cannot be undone.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(null)} disabled={busy} color="secondary">
            Keep it
          </Button>
          <Button color="error" variant="contained" disabled={busy} onClick={() => confirmDelete && run(() => deleteLeaveTypeAction(confirmDelete.id), () => setConfirmDelete(null))}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast !== null} autoHideDuration={7000} onClose={() => setToast(null)} message={toast ?? ""} />
    </Stack>
  );
}

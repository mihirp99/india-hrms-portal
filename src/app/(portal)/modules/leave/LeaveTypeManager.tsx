"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { deleteLeaveTypeAction, loadPolicyLeaveTypesAction, saveLeaveTypeAction, setLeaveTypeActiveAction } from "@/modules/leave/actions";
import type { LeaveTypeRow } from "@/modules/leave/queries";
import { EMPLOYMENT_TYPE_LABELS, GENDER_LABELS, REQUIRED_FIELD_KEYS, REQUIRED_FIELD_LABELS, describeTypeRules, formatDays, type AccrualMode, type EmploymentTypeValue } from "@/modules/leave/rules";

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
  accrualMode: AccrualMode;
  accrualPerMonth: string;
  maxAccumulation: string;
  advanceDaysAllowed: string;
  allowClubbing: boolean;
  lifetimeLimitCount: string;
  applicableEmploymentTypes: EmploymentTypeValue[];
  allowBackdated: boolean;
  requiredFields: string[];
  entitlementDaysPerEvent: string;
  validWithinDaysOfEvent: string;
  earliestStartDaysBeforeEvent: string;
  proofNote: string;
  blockedDuringNotice: boolean;
  prerequisiteTypeCode: string;
  proRataFirstYear: boolean;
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
  accrualMode: "UPFRONT",
  accrualPerMonth: "0",
  maxAccumulation: "",
  advanceDaysAllowed: "0",
  allowClubbing: true,
  lifetimeLimitCount: "",
  applicableEmploymentTypes: [],
  allowBackdated: true,
  requiredFields: [],
  entitlementDaysPerEvent: "",
  validWithinDaysOfEvent: "",
  earliestStartDaysBeforeEvent: "",
  proofNote: "",
  blockedDuringNotice: false,
  prerequisiteTypeCode: "",
  proRataFirstYear: true,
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
    accrualMode: t.accrualMode,
    accrualPerMonth: String(t.accrualPerMonth),
    maxAccumulation: t.maxAccumulation === null ? "" : String(t.maxAccumulation),
    advanceDaysAllowed: String(t.advanceDaysAllowed),
    allowClubbing: t.allowClubbing,
    lifetimeLimitCount: t.lifetimeLimitCount === null ? "" : String(t.lifetimeLimitCount),
    applicableEmploymentTypes: t.applicableEmploymentTypes,
    allowBackdated: t.allowBackdated,
    requiredFields: t.requiredFields,
    entitlementDaysPerEvent: t.entitlementDaysPerEvent === null ? "" : String(t.entitlementDaysPerEvent),
    validWithinDaysOfEvent: t.validWithinDaysOfEvent === null ? "" : String(t.validWithinDaysOfEvent),
    earliestStartDaysBeforeEvent: t.earliestStartDaysBeforeEvent === null ? "" : String(t.earliestStartDaysBeforeEvent),
    proofNote: t.proofNote ?? "",
    blockedDuringNotice: t.blockedDuringNotice,
    prerequisiteTypeCode: t.prerequisiteTypeCode ?? "",
    proRataFirstYear: t.proRataFirstYear,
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
          accrualMode: form.accrualMode,
          accrualPerMonth: num(form.accrualPerMonth),
          maxAccumulation: optionalNum(form.maxAccumulation),
          advanceDaysAllowed: num(form.advanceDaysAllowed),
          allowClubbing: form.allowClubbing,
          lifetimeLimitCount: optionalNum(form.lifetimeLimitCount),
          applicableEmploymentTypes: form.applicableEmploymentTypes,
          allowBackdated: form.allowBackdated,
          requiredFields: form.requiredFields,
          entitlementDaysPerEvent: optionalNum(form.entitlementDaysPerEvent),
          validWithinDaysOfEvent: optionalNum(form.validWithinDaysOfEvent),
          earliestStartDaysBeforeEvent: optionalNum(form.earliestStartDaysBeforeEvent),
          proofNote: form.proofNote.trim() === "" ? null : form.proofNote,
          blockedDuringNotice: form.blockedDuringNotice,
          prerequisiteTypeCode: form.prerequisiteTypeCode.trim() === "" ? null : form.prerequisiteTypeCode,
          proRataFirstYear: form.proRataFirstYear,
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
        <Button variant="contained" color="secondary" disabled={busy} onClick={() => run(() => loadPolicyLeaveTypesAction())}>
          Load SolidCAM policy leave types
        </Button>
      </Box>

      {types.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>No leave types yet.</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 560, mx: "auto", mt: 0.5 }}>
            Nothing is pre-loaded. Use &ldquo;Load SolidCAM policy leave types&rdquo; to create the types of the Leave and Attendance Policy (Annual, Casual, Marriage, Paternity, Maternity and related, Special, Bereavement, LOP and Intern leave), or add your own. The button is safe to press again: a type that already exists is never changed.
          </Typography>
        </Paper>
      ) : (
        <>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small" aria-label="Leave types" sx={{ minWidth: 720 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Leave type</TableCell>
                  <TableCell>How it gives days</TableCell>
                  <TableCell>Rules in plain English</TableCell>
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
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      {t.accrualMode === "MONTHLY" ? `${formatDays(t.accrualPerMonth)} each month` : t.accrualMode === "EVENT" ? `${t.entitlementDaysPerEvent !== null ? formatDays(t.entitlementDaysPerEvent) : "-"} per event` : `${formatDays(t.annualQuota)} on 1 Jan`}
                      <Typography variant="caption" color="text.secondary" component="div">
                        {t.accrualMode === "MONTHLY" ? "Accrued monthly" : t.accrualMode === "EVENT" ? "Event leave, no balance" : "Upfront"}
                        {!t.isPaid ? " · Unpaid" : ""}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ maxWidth: 460 }}>
                      <Box component="details">
                        <Typography component="summary" variant="body2" sx={{ cursor: "pointer", fontWeight: 600 }}>
                          Show rules
                        </Typography>
                        <Box component="ul" aria-label={`Rules for ${t.name}`} sx={{ m: 0, mt: 0.5, pl: 2.5, "& li": { fontSize: 13, color: "text.secondary", mb: 0.25 } }}>
                          {describeTypeRules(t).map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </Box>
                      </Box>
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
            <TextField label="How days are given" select value={form.accrualMode} onChange={(e) => set("accrualMode", e.target.value as AccrualMode)} size="small" slotProps={{ select: { native: true }, inputLabel: { shrink: true } }} sx={{ gridColumn: { sm: "1 / -1" } }}>
              <option value="UPFRONT">Upfront: the whole yearly quota on 1 January</option>
              <option value="MONTHLY">Monthly: a little at the end of every month</option>
              <option value="EVENT">Per event: no yearly balance (marriage, maternity, bereavement ...)</option>
            </TextField>
            {form.accrualMode !== "EVENT" && (
              <TextField label={form.accrualMode === "MONTHLY" ? "Days per year (for information)" : "Days granted per year"} type="number" value={form.annualQuota} onChange={(e) => set("annualQuota", e.target.value)} size="small" slotProps={{ htmlInput: { min: 0, step: 0.5 } }} helperText={form.accrualMode === "MONTHLY" ? "The yearly total, for example 15" : "0 if HR adds days manually, or for unpaid leave"} />
            )}
            {form.accrualMode === "MONTHLY" && <TextField label="Days added each month end" type="number" value={form.accrualPerMonth} onChange={(e) => set("accrualPerMonth", e.target.value)} size="small" slotProps={{ htmlInput: { min: 0, step: 0.125 } }} helperText="For example 1.25" />}
            {form.accrualMode === "EVENT" && <TextField label="Days given per event" type="number" value={form.entitlementDaysPerEvent} onChange={(e) => set("entitlementDaysPerEvent", e.target.value)} size="small" slotProps={{ htmlInput: { min: 0.5, step: 0.5 } }} helperText="All requests for the same event share this" />}
            {form.accrualMode === "EVENT" && <TextField label="Most times in a career" type="number" value={form.lifetimeLimitCount} onChange={(e) => set("lifetimeLimitCount", e.target.value)} size="small" slotProps={{ htmlInput: { min: 1, step: 1 } }} helperText="Empty for no limit. Marriage: 1, paternity: 2" />}
            {form.accrualMode !== "EVENT" && <TextField label="Carry forward up to (days)" type="number" value={form.carryForwardLimit} onChange={(e) => set("carryForwardLimit", e.target.value)} size="small" slotProps={{ htmlInput: { min: 0, step: 0.5 } }} helperText="0 means unused days lapse" />}
            {form.accrualMode !== "EVENT" && <TextField label="Balance never above (days)" type="number" value={form.maxAccumulation} onChange={(e) => set("maxAccumulation", e.target.value)} size="small" slotProps={{ htmlInput: { min: 0, step: 0.5 } }} helperText="Carry-forward plus earned. Empty for no ceiling" />}
            {form.accrualMode !== "EVENT" && <TextField label="Days allowed in advance" type="number" value={form.advanceDaysAllowed} onChange={(e) => set("advanceDaysAllowed", e.target.value)} size="small" slotProps={{ htmlInput: { min: 0, step: 0.5 } }} helperText="How far below zero the balance may go. 0 = not at all" />}
            <TextField label="Longest stretch (days)" type="number" value={form.maxConsecutiveDays} onChange={(e) => set("maxConsecutiveDays", e.target.value)} size="small" slotProps={{ htmlInput: { min: 1, step: 1 } }} helperText="Leave empty for no limit" />
            <TextField label="Notice needed (days)" type="number" value={form.minNoticeDays} onChange={(e) => set("minNoticeDays", e.target.value)} size="small" slotProps={{ htmlInput: { min: 0, step: 1 } }} helperText="0 allows same-day requests" />
            <TextField label="Proof needed after (days)" type="number" value={form.attachmentRequiredAfterDays} onChange={(e) => set("attachmentRequiredAfterDays", e.target.value)} size="small" slotProps={{ htmlInput: { min: 1, step: 1 } }} helperText="Above this many days the employee ticks a declaration. Empty for never" />
            <TextField label="Proof description" value={form.proofNote} onChange={(e) => set("proofNote", e.target.value)} size="small" helperText="For example a medical certificate" slotProps={{ htmlInput: { maxLength: 120 } }} />
            <TextField label="Only for" select value={form.applicableGender} onChange={(e) => set("applicableGender", e.target.value)} size="small" slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
              <option value="">Everyone</option>
              <option value="FEMALE">{GENDER_LABELS.FEMALE} only</option>
              <option value="MALE">{GENDER_LABELS.MALE} only</option>
              <option value="OTHER">{GENDER_LABELS.OTHER} only</option>
            </TextField>
            <TextField label="Display order" type="number" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} size="small" slotProps={{ htmlInput: { min: 0, step: 1 } }} />
            {form.accrualMode === "EVENT" && <TextField label="Must start within (days after the event)" type="number" value={form.validWithinDaysOfEvent} onChange={(e) => set("validWithinDaysOfEvent", e.target.value)} size="small" slotProps={{ htmlInput: { min: 1, step: 1 } }} helperText="Paternity: 60. Empty for no limit" />}
            {form.accrualMode === "EVENT" && <TextField label="May start at most (days before the event)" type="number" value={form.earliestStartDaysBeforeEvent} onChange={(e) => set("earliestStartDaysBeforeEvent", e.target.value)} size="small" slotProps={{ htmlInput: { min: 1, step: 1 } }} helperText="Maternity: 56 days before the delivery" />}
            {form.accrualMode === "EVENT" && <TextField label="Only after this leave type has ended (code)" value={form.prerequisiteTypeCode} onChange={(e) => set("prerequisiteTypeCode", e.target.value.toUpperCase())} size="small" helperText="For example MAT for critical illness" slotProps={{ htmlInput: { maxLength: 10 } }} />}
          </Box>
          <Typography variant="subtitle2" sx={{ mt: 2.5 }}>
            Who can use it (employment type)
          </Typography>
          <Stack direction="row" sx={{ flexWrap: "wrap" }} role="group" aria-label="Employment types">
            {(Object.keys(EMPLOYMENT_TYPE_LABELS) as EmploymentTypeValue[]).map((e) => (
              <FormControlLabel
                key={e}
                control={
                  <Checkbox
                    size="small"
                    checked={form.applicableEmploymentTypes.includes(e)}
                    onChange={(ev) => set("applicableEmploymentTypes", ev.target.checked ? [...form.applicableEmploymentTypes, e] : form.applicableEmploymentTypes.filter((x) => x !== e))}
                  />
                }
                label={EMPLOYMENT_TYPE_LABELS[e]}
              />
            ))}
          </Stack>
          <Typography variant="caption" color="text.secondary">
            Tick none for every employment type.
          </Typography>
          <Typography variant="subtitle2" sx={{ mt: 2 }}>
            Extra details asked when applying
          </Typography>
          <Stack direction="row" sx={{ flexWrap: "wrap" }} role="group" aria-label="Extra details">
            {REQUIRED_FIELD_KEYS.map((f) => (
              <FormControlLabel
                key={f}
                control={<Checkbox size="small" checked={form.requiredFields.includes(f)} onChange={(ev) => set("requiredFields", ev.target.checked ? [...form.requiredFields, f] : form.requiredFields.filter((x) => x !== f))} />}
                label={REQUIRED_FIELD_LABELS[f]}
              />
            ))}
          </Stack>
          <Stack sx={{ mt: 2 }}>
            <FormControlLabel control={<Switch checked={form.isPaid} onChange={(e) => set("isPaid", e.target.checked)} />} label="Paid leave" />
            <FormControlLabel control={<Switch checked={form.allowHalfDay} onChange={(e) => set("allowHalfDay", e.target.checked)} />} label="Allow half days" />
            <FormControlLabel control={<Switch checked={form.allowNegativeBalance} onChange={(e) => set("allowNegativeBalance", e.target.checked)} />} label="No balance check: may go below zero without limit (for example unpaid leave)" />
            <FormControlLabel control={<Switch checked={form.countWeekendsAndHolidays} onChange={(e) => set("countWeekendsAndHolidays", e.target.checked)} />} label="Count weekly offs and holidays inside the leave (for example maternity)" />
            <FormControlLabel control={<Switch checked={form.allowClubbing} onChange={(e) => set("allowClubbing", e.target.checked)} />} label="May be combined with other leave (off: it cannot touch any other leave)" />
            <FormControlLabel control={<Switch checked={form.allowBackdated} onChange={(e) => set("allowBackdated", e.target.checked)} />} label="May be applied for after it has started (up to 30 days)" />
            <FormControlLabel control={<Switch checked={form.blockedDuringNotice} onChange={(e) => set("blockedDuringNotice", e.target.checked)} />} label="Not available during the notice period (HR can make an exception)" />
            {form.accrualMode === "UPFRONT" && <FormControlLabel control={<Switch checked={form.proRataFirstYear} onChange={(e) => set("proRataFirstYear", e.target.checked)} />} label="Pro-rate for people who join during the year" />}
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

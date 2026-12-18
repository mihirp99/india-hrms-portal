"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Add from "@mui/icons-material/Add";
import { applyWfhAction } from "@/modules/wfh/actions";
import {
  MAX_REASON_LENGTH,
  evaluateWfhRequest,
  formatWfhDays,
  isIsoDate,
  type BusyRange,
  type WfhEmployeeFacts,
} from "@/modules/wfh/rules";

interface Props {
  today: string;
  employee: WfhEmployeeFacts;
  holidays: string[];
  existing: BusyRange[];
  disabledReason?: string;
  /** HR / Admin requesting for somebody else. */
  employees?: Array<{ id: string; name: string; employeeCode: string }>;
  selfEmployeeId?: string | null;
}

export default function RequestWfhDialog({ today, employee, holidays, existing, disabledReason, employees, selfEmployeeId }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState(selfEmployeeId ?? employees?.[0]?.id ?? "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const inFlight = useRef(false);
  const holidaySet = useMemo(() => new Set(holidays), [holidays]);
  const onBehalf = Boolean(employees && employeeId && employeeId !== selfEmployeeId);

  const evaluation = useMemo(() => {
    if (!isIsoDate(startDate) || !isIsoDate(endDate)) return null;
    // Live preview uses the signed-in employee's facts unless HR picked someone else. The server re-checks the chosen employee.
    return evaluateWfhRequest({ today, employee, startDate, endDate, reason, holidays: holidaySet, existing: onBehalf ? [] : existing });
  }, [today, employee, startDate, endDate, reason, holidaySet, existing, onBehalf]);

  function reset() {
    setStartDate("");
    setEndDate("");
    setReason("");
    setServerError(null);
    setEmployeeId(selfEmployeeId ?? "");
  }

  function submit() {
    if (inFlight.current) return;
    if (!onBehalf && !evaluation?.ok) return;
    if (onBehalf && (!isIsoDate(startDate) || !isIsoDate(endDate) || reason.trim().length < 3)) {
      setServerError("Choose the dates and give a short reason.");
      return;
    }
    inFlight.current = true;
    setServerError(null);
    startTransition(async () => {
      try {
        const result = await applyWfhAction({
          startDate,
          endDate: endDate || startDate,
          reason,
          ...(onBehalf ? { employeeId } : {}),
        });
        if (result.error) {
          setServerError(result.errors?.length ? result.errors.join(" ") : result.error);
          return;
        }
        setOpen(false);
        reset();
        setToast(result.message ?? "Request sent.");
        router.refresh();
      } finally {
        inFlight.current = false;
      }
    });
  }

  return (
    <>
      <Button variant="contained" startIcon={<Add />} onClick={() => setOpen(true)} disabled={Boolean(disabledReason)}>
        Request work from home
      </Button>
      {disabledReason && (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
          {disabledReason}
        </Typography>
      )}
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Request work from home</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Weekly offs and company holidays inside the dates are not counted. Your reporting manager and then HR approve the request.
            </Typography>
            {serverError && (
              <Alert severity="error" role="alert">
                {serverError}
              </Alert>
            )}
            {employees && employees.length > 0 && (
              <TextField
                select
                label="Employee"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
                fullWidth
              >
                {selfEmployeeId && <option value={selfEmployeeId}>Myself</option>}
                {employees
                  .filter((e) => e.id !== selfEmployeeId)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.employeeCode})
                    </option>
                  ))}
              </TextField>
            )}
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField label="From" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: today } }} fullWidth required />
              <TextField label="To" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: startDate || today } }} fullWidth required />
            </Stack>
            <TextField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} multiline minRows={2} fullWidth required slotProps={{ htmlInput: { maxLength: MAX_REASON_LENGTH } }} />
            {evaluation && !evaluation.ok && !onBehalf && (
              <Alert severity="warning" variant="outlined">
                {evaluation.errors[0]}
              </Alert>
            )}
            {evaluation?.ok && (
              <Typography variant="body2">
                This request covers {formatWfhDays(evaluation.days)}.
              </Typography>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setOpen(false)} color="secondary" disabled={busy}>
            Close
          </Button>
          <Button onClick={submit} variant="contained" disabled={busy || (!onBehalf && !evaluation?.ok)}>
            {busy ? "Sending..." : "Send request"}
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

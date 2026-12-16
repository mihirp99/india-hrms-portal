"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Add from "@mui/icons-material/Add";
import { applyLeaveAction } from "@/modules/leave/actions";
import {
  HALF_LABELS,
  MAX_BACKDATE_DAYS,
  MAX_REASON_LENGTH,
  addDays,
  evaluateLeaveRequest,
  formatDays,
  formatIsoDate,
  isIsoDate,
  type EmployeeFacts,
  type LeaveHalf,
  type LeaveTypeRules,
  type RangeLike,
} from "@/modules/leave/rules";

export interface ApplyType extends LeaveTypeRules {
  id: string;
}

interface Props {
  types: ApplyType[];
  /** typeId -> year -> balance and waiting days */
  balances: Record<string, Record<string, { balance: number; pending: number }>>;
  holidays: string[];
  existing: RangeLike[];
  employee: EmployeeFacts;
  today: string;
  disabledReason?: string;
}

const selectProps = { select: { native: true }, inputLabel: { shrink: true } } as const;

/**
 * The Apply leave dialog. It runs the same pure rules as the server (evaluateLeaveRequest) on every change to show
 * "this will use N days / balance after" live; the server checks everything again when you press Send.
 */
export default function ApplyLeaveDialog({ types, balances, holidays, existing, employee, today, disabledReason }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typeId, setTypeId] = useState(types[0]?.id ?? "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [startHalf, setStartHalf] = useState<LeaveHalf>("FULL");
  const [endHalf, setEndHalf] = useState<LeaveHalf>("FULL");
  const [reason, setReason] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const inFlight = useRef(false);

  const type = types.find((t) => t.id === typeId) ?? null;
  const holidaySet = useMemo(() => new Set(holidays), [holidays]);
  const haveDates = isIsoDate(startDate) && isIsoDate(endDate);
  const single = haveDates && startDate === endDate;
  // Keep the half-day choices valid when the dates change, without extra effects.
  const effStart: LeaveHalf = !type?.allowHalfDay ? "FULL" : single ? startHalf : startHalf === "FIRST_HALF" ? "FULL" : startHalf;
  const effEnd: LeaveHalf = !type?.allowHalfDay ? "FULL" : single ? effStart : endHalf === "SECOND_HALF" ? "FULL" : endHalf;

  const evaluation = useMemo(() => {
    if (!type || !haveDates) return null;
    return evaluateLeaveRequest({
      today,
      employee,
      type,
      startDate,
      endDate,
      startHalf: effStart,
      endHalf: effEnd,
      reason,
      holidays: holidaySet,
      existing,
      balances: balances[type.id] ?? {},
    });
  }, [type, haveDates, today, employee, startDate, endDate, effStart, effEnd, reason, holidaySet, existing, balances]);

  function reset() {
    setStartDate("");
    setEndDate("");
    setStartHalf("FULL");
    setEndHalf("FULL");
    setReason("");
    setServerError(null);
  }

  function submit() {
    if (!type || !evaluation?.ok || inFlight.current) return;
    inFlight.current = true;
    setServerError(null);
    startTransition(async () => {
      try {
        const result = await applyLeaveAction({ leaveTypeId: type.id, startDate, endDate, startHalf: effStart, endHalf: effEnd, reason });
        if (result.error) {
          setServerError(result.errors?.length ? result.errors.join(" ") : result.error);
          return;
        }
        setOpen(false);
        reset();
        setToast(result.message ?? "Leave request sent.");
        router.refresh();
      } finally {
        inFlight.current = false;
      }
    });
  }

  const earliestStart = addDays(today, -MAX_BACKDATE_DAYS);
  const years = evaluation ? Object.keys(evaluation.byYear) : [];

  return (
    <>
      <Button
        variant="contained"
        startIcon={<Add />}
        onClick={() => {
          reset();
          setOpen(true);
        }}
        disabled={types.length === 0 || Boolean(disabledReason)}
        title={disabledReason}
      >
        Apply for leave
      </Button>

      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="sm" aria-labelledby="apply-leave-title">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          noValidate
        >
          <DialogTitle id="apply-leave-title">Apply for leave</DialogTitle>
          <DialogContent>
            <Stack spacing={2.5} sx={{ pt: 1 }}>
              {serverError && (
                <Alert severity="error" role="alert">
                  {serverError}
                </Alert>
              )}
              <TextField label="Leave type" select value={typeId} onChange={(e) => setTypeId(e.target.value)} size="small" fullWidth slotProps={selectProps}>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </TextField>

              <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
                <TextField
                  label="From"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (!endDate || endDate < e.target.value) setEndDate(e.target.value);
                  }}
                  size="small"
                  required
                  slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: earliestStart } }}
                />
                <TextField label="To" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} size="small" required slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: startDate || earliestStart } }} />
              </Box>

              {type?.allowHalfDay && haveDates && (
                <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: single ? "1fr" : "1fr 1fr" } }}>
                  <TextField
                    label={single ? "Duration" : "First day"}
                    select
                    value={effStart}
                    onChange={(e) => setStartHalf(e.target.value as LeaveHalf)}
                    size="small"
                    slotProps={selectProps}
                    helperText={single ? "Choose a half day if you only need the morning or the afternoon." : "Start in the second half if you work the morning."}
                  >
                    <option value="FULL">{HALF_LABELS.FULL}</option>
                    {single && <option value="FIRST_HALF">{HALF_LABELS.FIRST_HALF}</option>}
                    <option value="SECOND_HALF">{HALF_LABELS.SECOND_HALF}</option>
                  </TextField>
                  {!single && (
                    <TextField label="Last day" select value={effEnd} onChange={(e) => setEndHalf(e.target.value as LeaveHalf)} size="small" slotProps={selectProps} helperText="End in the first half if you are back after lunch.">
                      <option value="FULL">{HALF_LABELS.FULL}</option>
                      <option value="FIRST_HALF">{HALF_LABELS.FIRST_HALF}</option>
                    </TextField>
                  )}
                </Box>
              )}

              <TextField
                label={type?.requiresReasonAlways ? "Reason" : "Reason (optional)"}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                multiline
                minRows={2}
                fullWidth
                required={type?.requiresReasonAlways}
                slotProps={{ htmlInput: { maxLength: MAX_REASON_LENGTH } }}
                helperText={`${reason.length}/${MAX_REASON_LENGTH}`}
              />

              <Box aria-live="polite" sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 2, bgcolor: "#faf7f1" }}>
                {!haveDates || !evaluation ? (
                  <Typography variant="body2" color="text.secondary">
                    Choose your dates to see how many leave days this will use.
                  </Typography>
                ) : (
                  <Stack spacing={1}>
                    {evaluation.days > 0 && (
                      <Typography sx={{ fontWeight: 700 }}>
                        This will use {formatDays(evaluation.days)}
                        <Typography component="span" color="text.secondary" sx={{ fontWeight: 400 }}>
                          {" "}
                          ({formatIsoDate(startDate)}
                          {startDate !== endDate ? ` to ${formatIsoDate(endDate)}` : ""})
                        </Typography>
                      </Typography>
                    )}
                    {years.length > 0 && (
                      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75 }}>
                        {years.map((y) => (
                          <Chip key={y} size="small" variant="outlined" color={(evaluation.balanceAfter[y] ?? 0) < 0 ? "error" : "default"} label={`Balance after${years.length > 1 ? ` (${y})` : ""}: ${formatDays(evaluation.balanceAfter[y] ?? 0)}`} />
                        ))}
                      </Stack>
                    )}
                    {evaluation.errors.map((e) => (
                      <Alert key={e} severity="error" variant="outlined" sx={{ py: 0 }}>
                        {e}
                      </Alert>
                    ))}
                    {evaluation.warnings.map((w) => (
                      <Alert key={w} severity="info" variant="outlined" sx={{ py: 0 }}>
                        {w}
                      </Alert>
                    ))}
                  </Stack>
                )}
              </Box>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setOpen(false)} color="secondary" disabled={busy}>
              Close
            </Button>
            <Button type="submit" variant="contained" disabled={busy || !evaluation?.ok}>
              {busy ? "Sending..." : "Send request"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Snackbar open={toast !== null} autoHideDuration={6000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" variant="filled" onClose={() => setToast(null)}>
          {toast}
        </Alert>
      </Snackbar>
    </>
  );
}

"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Add from "@mui/icons-material/Add";
import { applyLeaveAction } from "@/modules/leave/actions";
import type { ApplyContext } from "@/modules/leave/apply-context";
import {
  HALF_LABELS,
  MAX_BACKDATE_DAYS,
  MAX_REASON_LENGTH,
  MIN_OVERRIDE_REASON,
  RELATIONSHIPS,
  RELATIONSHIP_KEYS,
  addDays,
  deriveEvaluationContext,
  describeTypeRules,
  evaluateLeaveRequest,
  formatDays,
  formatIsoDate,
  isIsoDate,
  type LeaveHalf,
} from "@/modules/leave/rules";

interface Props {
  context: ApplyContext;
  disabledReason?: string;
  /** HR / Admin applying for somebody else: shows the exception box and sends the employee id. */
  onBehalf?: { employeeId: string; name: string } | null;
}

const selectProps = { select: { native: true }, inputLabel: { shrink: true } } as const;

/**
 * The Apply leave dialog. It runs the same pure rules as the server (evaluateLeaveRequest) on every change to show
 * "this will use N days / balance after" live; the server checks everything again when you press Send.
 */
export default function ApplyLeaveDialog({ context, disabledReason, onBehalf = null }: Props) {
  const { types, balances, holidays, facts, employee, today } = context;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typeId, setTypeId] = useState(types[0]?.id ?? "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [startHalf, setStartHalf] = useState<LeaveHalf>("FULL");
  const [endHalf, setEndHalf] = useState<LeaveHalf>("FULL");
  const [reason, setReason] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [relationship, setRelationship] = useState("");
  const [proofDeclared, setProofDeclared] = useState(false);
  const [exception, setException] = useState(false);
  const [exceptionReason, setExceptionReason] = useState("");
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
    const derived = deriveEvaluationContext(type, facts);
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
      existing: derived.existing,
      history: derived.history,
      prerequisite: derived.prerequisite,
      balances: balances[type.id] ?? {},
      details: { eventDate: eventDate || null, expectedDeliveryDate: expectedDeliveryDate || null, relationship: relationship || null, proofDeclared },
      override: onBehalf && exception ? { reason: exceptionReason } : null,
    });
  }, [type, haveDates, today, employee, startDate, endDate, effStart, effEnd, reason, holidaySet, facts, balances, eventDate, expectedDeliveryDate, relationship, proofDeclared, onBehalf, exception, exceptionReason]);
  const rules = useMemo(() => (type ? describeTypeRules(type) : []), [type]);
  const wants = (field: string) => Boolean(type?.requiredFields?.includes(field));
  const showProof = Boolean(type && (wants("proofDeclaration") || (type.attachmentRequiredAfterDays !== null && (evaluation?.days ?? 0) > type.attachmentRequiredAfterDays)));

  function reset() {
    setStartDate("");
    setEndDate("");
    setStartHalf("FULL");
    setEndHalf("FULL");
    setReason("");
    setEventDate("");
    setExpectedDeliveryDate("");
    setRelationship("");
    setProofDeclared(false);
    setException(false);
    setExceptionReason("");
    setServerError(null);
  }

  function submit() {
    if (!type || !evaluation?.ok || inFlight.current) return;
    inFlight.current = true;
    setServerError(null);
    startTransition(async () => {
      try {
        const result = await applyLeaveAction({
          leaveTypeId: type.id,
          startDate,
          endDate,
          startHalf: effStart,
          endHalf: effEnd,
          reason,
          eventDate: wants("eventDate") && eventDate ? eventDate : null,
          expectedDeliveryDate: wants("expectedDeliveryDate") && expectedDeliveryDate ? expectedDeliveryDate : null,
          relationship: wants("relationship") && relationship ? relationship : null,
          proofDeclared: showProof ? proofDeclared : false,
          ...(onBehalf ? { employeeId: onBehalf.employeeId, overrideReason: exception ? exceptionReason : null } : {}),
        });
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

  const earliestStart = onBehalf && exception ? addDays(today, -365) : addDays(today, type && !type.allowBackdated ? 0 : -MAX_BACKDATE_DAYS);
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
        {onBehalf ? "Apply on behalf" : "Apply for leave"}
      </Button>

      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="sm" aria-labelledby="apply-leave-title">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          noValidate
        >
          <DialogTitle id="apply-leave-title">{onBehalf ? `Apply for leave on behalf of ${onBehalf.name}` : "Apply for leave"}</DialogTitle>
          <DialogContent>
            <Stack spacing={2.5} sx={{ pt: 1 }}>
              {serverError && (
                <Alert severity="error" role="alert">
                  {serverError}
                </Alert>
              )}
              <TextField
                label="Leave type"
                select
                value={typeId}
                onChange={(e) => {
                  setTypeId(e.target.value);
                  setEventDate("");
                  setExpectedDeliveryDate("");
                  setRelationship("");
                  setProofDeclared(false);
                }}
                size="small"
                fullWidth
                slotProps={selectProps}
              >
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </TextField>

              {type && (
                <Box component="details" sx={{ border: 1, borderColor: "divider", borderRadius: 2, px: 2, py: 1, bgcolor: "#faf7f1" }}>
                  <Typography component="summary" variant="body2" sx={{ fontWeight: 600, cursor: "pointer" }}>
                    Rules for {type.name}
                  </Typography>
                  <Box component="ul" aria-label={`Rules for ${type.name}`} sx={{ m: 0, mt: 1, pl: 2.5, "& li": { fontSize: 13, color: "text.secondary", mb: 0.5 } }}>
                    {rules.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </Box>
                </Box>
              )}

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

              {(wants("eventDate") || wants("expectedDeliveryDate") || wants("relationship")) && (
                <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
                  {wants("eventDate") && (
                    <TextField
                      label={type?.code === "BRV" ? "Date of the death" : type?.code === "PAT" ? "Date of birth / adoption" : "Date of the event"}
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      size="small"
                      required
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  )}
                  {wants("expectedDeliveryDate") && (
                    <TextField label="Expected delivery date" type="date" value={expectedDeliveryDate} onChange={(e) => setExpectedDeliveryDate(e.target.value)} size="small" required slotProps={{ inputLabel: { shrink: true } }} />
                  )}
                  {wants("relationship") && (
                    <TextField label="Relationship" select value={relationship} onChange={(e) => setRelationship(e.target.value)} size="small" required slotProps={selectProps}>
                      <option value="">Choose...</option>
                      {RELATIONSHIP_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {RELATIONSHIPS[k]}
                        </option>
                      ))}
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

              {showProof && type && (
                <FormControlLabel
                  control={<Checkbox checked={proofDeclared} onChange={(e) => setProofDeclared(e.target.checked)} />}
                  label={`I declare that I hold ${type.proofNote ?? "the supporting document"}${type.attachmentRequiredAfterDays !== null && !wants("proofDeclaration") ? " if this leave is for illness" : ""} and will give it to HR when asked.`}
                  slotProps={{ typography: { variant: "body2" } }}
                />
              )}

              {onBehalf && (
                <Box sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 2 }}>
                  <FormControlLabel control={<Checkbox checked={exception} onChange={(e) => setException(e.target.checked)} />} label="HR exception to the policy (approved by Head-HR)" slotProps={{ typography: { variant: "body2", sx: { fontWeight: 600 } } }} />
                  {exception && (
                    <TextField
                      label="Reason for the exception (required, saved and shown to approvers)"
                      value={exceptionReason}
                      onChange={(e) => setExceptionReason(e.target.value)}
                      size="small"
                      fullWidth
                      required
                      multiline
                      minRows={2}
                      sx={{ mt: 1 }}
                      helperText={`At least ${MIN_OVERRIDE_REASON} characters. It waives the rules that allow an exception (notice period, backdating, clubbing, longest stretch, notice, event windows, lifetime limits); it never waives balances, overlaps or entitlements.`}
                    />
                  )}
                </Box>
              )}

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

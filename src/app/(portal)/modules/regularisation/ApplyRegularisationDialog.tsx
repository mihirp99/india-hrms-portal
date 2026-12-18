"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import Add from "@mui/icons-material/Add";
import Delete from "@mui/icons-material/Delete";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { applyRegularisationAction } from "@/modules/regularisation/actions";
import { PUNCH_KINDS, PUNCH_KIND_LABELS, type PunchKind } from "@/modules/regularisation/rules";

interface EmployeeOption {
  id: string;
  name: string;
  code: string;
}

interface PunchRow {
  kind: PunchKind;
  time: string;
}

const selectSlot = { select: { native: true }, inputLabel: { shrink: true } } as const;

export default function ApplyRegularisationDialog({
  today,
  employees = [],
  canApplyForOthers = false,
  disabledReason,
}: {
  today: string;
  employees?: EmployeeOption[];
  canApplyForOthers?: boolean;
  disabledReason?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [reason, setReason] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [punches, setPunches] = useState<PunchRow[]>([{ kind: "CHECK_IN", time: "10:00" }]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const inFlight = useRef(false);

  function reset() {
    setDate(today);
    setReason("");
    setEmployeeId("");
    setPunches([{ kind: "CHECK_IN", time: "10:00" }]);
    setServerError(null);
  }

  function submit() {
    if (inFlight.current || disabledReason) return;
    inFlight.current = true;
    setServerError(null);
    start(async () => {
      const result = await applyRegularisationAction({
        date,
        reason,
        punches,
        ...(canApplyForOthers && employeeId ? { employeeId } : {}),
      });
      inFlight.current = false;
      if (result.error) setServerError(result.error);
      else {
        setToast(result.message ?? "Sent.");
        setOpen(false);
        reset();
        router.refresh();
      }
    });
  }

  return (
    <>
      <Button
        variant="contained"
        startIcon={<Add />}
        disabled={Boolean(disabledReason)}
        onClick={() => {
          reset();
          setOpen(true);
        }}
        title={disabledReason}
      >
        Request correction
      </Button>
      {disabledReason && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {disabledReason}
        </Typography>
      )}

      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Request attendance regularisation</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Add the punches that should be recorded for that day (India Standard Time). Your reporting manager, then HR, will review.
              Approved punches are written with source Regularisation.
            </Typography>
            {serverError && <Alert severity="error">{serverError}</Alert>}
            {canApplyForOthers && (
              <TextField
                label="Employee (optional — leave blank for yourself)"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                select
                fullWidth
                slotProps={selectSlot}
              >
                <option value="">Myself</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.code})
                  </option>
                ))}
              </TextField>
            )}
            <TextField
              label="Day"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              fullWidth
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today } }}
            />
            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Punches to add
              </Typography>
              <Stack spacing={1.5}>
                {punches.map((row, index) => (
                  <Stack key={index} direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "center" } }}>
                    <TextField
                      label="Type"
                      value={row.kind}
                      onChange={(e) => {
                        const next = [...punches];
                        next[index] = { ...row, kind: e.target.value as PunchKind };
                        setPunches(next);
                      }}
                      select
                      fullWidth
                      slotProps={selectSlot}
                    >
                      {PUNCH_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {PUNCH_KIND_LABELS[k]}
                        </option>
                      ))}
                    </TextField>
                    <TextField
                      label="Time (IST)"
                      type="time"
                      value={row.time}
                      onChange={(e) => {
                        const next = [...punches];
                        next[index] = { ...row, time: e.target.value };
                        setPunches(next);
                      }}
                      fullWidth
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <IconButton
                      aria-label="Remove punch"
                      disabled={punches.length <= 1 || busy}
                      onClick={() => setPunches(punches.filter((_, i) => i !== index))}
                    >
                      <Delete />
                    </IconButton>
                  </Stack>
                ))}
              </Stack>
              <Button
                size="small"
                sx={{ mt: 1 }}
                disabled={punches.length >= 8 || busy}
                onClick={() => setPunches([...punches, { kind: "CHECK_OUT", time: "18:00" }])}
              >
                Add another punch
              </Button>
            </Box>
            <TextField
              label="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              fullWidth
              multiline
              minRows={2}
              required
              helperText="At least 5 characters. For example: forgot to check out."
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={busy}>
            Close
          </Button>
          <Button variant="contained" onClick={submit} disabled={busy}>
            {busy ? "Sending…" : "Send for approval"}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={Boolean(toast)} autoHideDuration={4000} onClose={() => setToast(null)} message={toast} />
    </>
  );
}

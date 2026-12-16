"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Snackbar from "@mui/material/Snackbar";
import TextField from "@mui/material/TextField";
import { adjustBalanceAction, runCarryForwardAction, runMonthlyAccrualAction, runYearlyGrantAction } from "@/modules/leave/actions";

export interface AdjustTypeOption {
  id: string;
  name: string;
  balance: number;
}

interface AdjustProps {
  employeeId: string;
  employeeName: string;
  year: number;
  types: AdjustTypeOption[];
  defaultTypeId?: string;
  size?: "small" | "medium";
}

export function AdjustBalanceButton({ employeeId, employeeName, year, types, defaultTypeId, size = "small" }: AdjustProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typeId, setTypeId] = useState(defaultTypeId ?? types[0]?.id ?? "");
  const [days, setDays] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const inFlight = useRef(false);
  const current = types.find((t) => t.id === typeId);

  function submit() {
    if (inFlight.current) return;
    const value = Number(days);
    if (days.trim() === "" || !Number.isFinite(value) || value === 0) {
      setError("Enter the days to add (for example 2) or take away (for example -1.5).");
      return;
    }
    if (Math.abs(value * 2 - Math.round(value * 2)) > 1e-9) {
      setError("Use whole or half days only.");
      return;
    }
    if (reason.trim().length < 3) {
      setError("A reason is required. It is saved with the entry and cannot be changed later.");
      return;
    }
    inFlight.current = true;
    startTransition(async () => {
      try {
        const result = await adjustBalanceAction({ employeeId, leaveTypeId: typeId, year, days: value, reason });
        if (result.error) {
          setError(result.error);
          return;
        }
        setOpen(false);
        setToast(result.message ?? "Balance adjusted.");
        router.refresh();
      } finally {
        inFlight.current = false;
      }
    });
  }

  return (
    <>
      <Button
        size={size}
        variant="outlined"
        color="secondary"
        disabled={types.length === 0}
        onClick={() => {
          setTypeId(defaultTypeId ?? types[0]?.id ?? "");
          setDays("");
          setReason("");
          setError(null);
          setOpen(true);
        }}
        aria-label={`Adjust balance for ${employeeName}`}
      >
        Adjust
      </Button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Adjust leave balance</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            {employeeName}, leave year {year}. This adds a permanent entry to the ledger; earlier entries are never edited.
          </DialogContentText>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }} role="alert">
              {error}
            </Alert>
          )}
          <Box sx={{ display: "grid", gap: 2 }}>
            <TextField label="Leave type" select value={typeId} onChange={(e) => setTypeId(e.target.value)} size="small" slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </TextField>
            <TextField
              label="Days to add or take away"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              type="number"
              size="small"
              slotProps={{ htmlInput: { step: 0.5, inputMode: "decimal" }, inputLabel: { shrink: true } }}
              helperText={current ? `Current balance ${current.balance}. Use a minus sign to take days away.` : "Use a minus sign to take days away."}
            />
            <TextField label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} multiline minRows={2} size="small" required slotProps={{ htmlInput: { maxLength: 500 } }} helperText="Required. Shown in the ledger." />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={busy} color="secondary">
            Close
          </Button>
          <Button onClick={submit} disabled={busy} variant="contained">
            {busy ? "Saving..." : "Save adjustment"}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast !== null} autoHideDuration={6000} onClose={() => setToast(null)} message={toast ?? ""} />
    </>
  );
}

type Pending = { kind: "grant" } | { kind: "carry" } | { kind: "accrual" } | null;

export function GrantControls({ year }: { year: number }) {
  const router = useRouter();
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const inFlight = useRef(false);

  function confirm() {
    if (!pending || inFlight.current) return;
    inFlight.current = true;
    startTransition(async () => {
      try {
        const result = pending.kind === "grant" ? await runYearlyGrantAction(year) : pending.kind === "accrual" ? await runMonthlyAccrualAction(year) : await runCarryForwardAction(year - 1);
        if (result.error) {
          setError(result.error);
          return;
        }
        setPending(null);
        setToast(result.message ?? "Done.");
        router.refresh();
      } finally {
        inFlight.current = false;
      }
    });
  }

  return (
    <>
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
        <Button
          variant="contained"
          onClick={() => {
            setError(null);
            setPending({ kind: "grant" });
          }}
        >
          Run yearly grant for {year}
        </Button>
        <Button
          variant="contained"
          onClick={() => {
            setError(null);
            setPending({ kind: "accrual" });
          }}
        >
          Run monthly accrual
        </Button>
        <Button
          variant="outlined"
          color="secondary"
          onClick={() => {
            setError(null);
            setPending({ kind: "carry" });
          }}
        >
          Carry forward balances from {year - 1}
        </Button>
      </Box>
      <Dialog open={pending !== null} onClose={() => !busy && setPending(null)} fullWidth maxWidth="xs">
        <DialogTitle>{pending?.kind === "carry" ? `Carry forward from ${year - 1} to ${year}?` : pending?.kind === "accrual" ? "Run the monthly accrual?" : `Grant ${year} leave to everyone?`}</DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }} role="alert">
              {error}
            </Alert>
          )}
          <DialogContentText>
            {pending?.kind === "accrual"
              ? `Adds the monthly leave (Annual Leave 1.25 days, Intern Leave 1 day) for every month that is over, from January ${year} up to today, for every employee who has not left. A month is never added twice, so it is safe to run again. In the month of joining the full amount is added if the person joined on or before the 15th, otherwise half. The same accrual also happens automatically when someone opens their leave page or applies for leave.`
              : pending?.kind === "carry"
              ? `Unused days of leave types that allow carry-forward move into ${year}, up to each type's limit. It is safe to run again: it never carries the same days twice. Run it once ${year - 1} is over.`
              : `Every active and on-notice employee who has not yet been granted ${year} leave receives the full yearly quota of each leave type (pro-rated for people who joined during ${year}). Nobody is granted twice, so it is safe to run again. This also happens automatically the first time someone opens their leave page.`}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPending(null)} disabled={busy} color="secondary">
            Cancel
          </Button>
          <Button onClick={confirm} disabled={busy} variant="contained">
            {busy ? "Working..." : "Run it"}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast !== null} autoHideDuration={8000} onClose={() => setToast(null)} message={toast ?? ""} />
    </>
  );
}

"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import { revealSensitiveFieldAction } from "@/modules/employees/actions";
import type { SensitiveField } from "@/modules/employees/sensitive-fields";

export interface SensitiveRow {
  field: SensitiveField;
  label: string;
  /** Masked text such as XXXXXX234F, or null when nothing is stored. */
  mask: string | null;
}

const VISIBLE_MS = 30_000;

/** Masked values with an explicit, audit-logged "Reveal". A revealed value hides itself again after 30 seconds. */
export default function SensitivePanel({ employeeId, rows, canReveal }: { employeeId: string; rows: SensitiveRow[]; canReveal: boolean }) {
  const [revealed, setRevealed] = useState<Partial<Record<SensitiveField, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<SensitiveField, string>>>({});
  const [busyField, setBusyField] = useState<SensitiveField | null>(null);
  const [, startTransition] = useTransition();
  const timers = useRef<Partial<Record<SensitiveField, ReturnType<typeof setTimeout>>>>({});

  useEffect(() => {
    const active = timers.current;
    return () => Object.values(active).forEach((t) => t && clearTimeout(t));
  }, []);

  function hide(field: SensitiveField) {
    clearTimeout(timers.current[field]);
    setRevealed((r) => {
      const next = { ...r };
      delete next[field];
      return next;
    });
  }

  function reveal(field: SensitiveField) {
    setBusyField(field);
    setErrors((e) => ({ ...e, [field]: undefined }));
    startTransition(async () => {
      const result = await revealSensitiveFieldAction(employeeId, field);
      setBusyField(null);
      if (result.error || result.value === undefined) {
        setErrors((e) => ({ ...e, [field]: result.error ?? "The value could not be shown." }));
        return;
      }
      setRevealed((r) => ({ ...r, [field]: result.value }));
      clearTimeout(timers.current[field]);
      timers.current[field] = setTimeout(() => hide(field), VISIBLE_MS);
    });
  }

  return (
    <Box>
      <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
        {canReveal
          ? "Values are encrypted in the database and shown masked. Revealing one is recorded in the audit trail (who, which field, when - never the value) and it hides itself again after 30 seconds."
          : "Values are encrypted in the database and shown masked. Admin, HR and Finance can reveal a value when they need it."}
      </Alert>
      {rows.map((row, index) => {
        const value = revealed[row.field];
        const shown = value !== undefined;
        return (
          <Box key={row.field} sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5, py: 1.25, borderTop: index === 0 ? 0 : 1, borderColor: "divider" }}>
            <Typography variant="body2" color="text.secondary" sx={{ width: { xs: "100%", sm: 200 }, flexShrink: 0 }}>
              {row.label}
            </Typography>
            <Typography
              component="div"
              data-testid={`sensitive-${row.field}`}
              sx={{ fontFamily: "ui-monospace, Menlo, Consolas, monospace", fontWeight: 700, letterSpacing: "0.04em", flex: 1, minWidth: 160, overflowWrap: "anywhere" }}
              color={row.mask ? "text.primary" : "text.secondary"}
            >
              {shown ? value : (row.mask ?? "Not provided")}
            </Typography>
            {row.mask && canReveal && (
              <Button
                size="small"
                variant="outlined"
                color="secondary"
                startIcon={shown ? <VisibilityOff /> : <Visibility />}
                disabled={busyField === row.field}
                onClick={() => (shown ? hide(row.field) : reveal(row.field))}
                aria-label={`${shown ? "Hide" : "Reveal"} ${row.label}`}
              >
                {shown ? "Hide" : busyField === row.field ? "Revealing..." : "Reveal"}
              </Button>
            )}
            {errors[row.field] && (
              <Alert severity="error" role="alert" sx={{ width: "100%" }}>
                {errors[row.field]}
              </Alert>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

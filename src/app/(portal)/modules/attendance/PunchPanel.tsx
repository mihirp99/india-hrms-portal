"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { punchSelfAction } from "@/modules/attendance/actions";
import type { PunchKind } from "@/modules/attendance/rules";

export interface TodayBoard {
  today: string;
  businessHoursLabel: string;
  profile: { scheduleKind: string; scheduleLabel: string; expectedMinutesPerDay: number };
  status: string;
  statusLabel: string;
  workedMinutes: number;
  workedLabel: string;
  breakMinutes: number;
  breakLabel: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  onBreak: boolean;
  checkedIn: boolean;
  holidayName: string | null;
  punches: { id: string; kind: PunchKind; kindLabel: string; at: string; note: string | null }[];
}

const STATUS_COLOR: Record<string, "default" | "success" | "warning" | "error" | "info"> = {
  OPEN: "info",
  PRESENT: "success",
  HALF_DAY: "warning",
  ABSENT: "error",
  ON_LEAVE: "warning",
  WEEKLY_OFF: "default",
  HOLIDAY: "default",
};

export default function PunchPanel({ board }: { board: TodayBoard }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function punch(kind: PunchKind) {
    setError(null);
    setMessage(null);
    start(async () => {
      const result = await punchSelfAction({ kind });
      if (result.error) setError(result.error);
      else {
        setMessage(result.message ?? "Saved.");
        router.refresh();
      }
    });
  }

  const nonWorking = board.status === "WEEKLY_OFF" || board.status === "HOLIDAY" || board.status === "ON_LEAVE";

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error">{error}</Alert>}
      {message && <Alert severity="success">{message}</Alert>}

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(4, 1fr)" } }}>
        <Stat label="Status" value={board.statusLabel} chip={<Chip size="small" label={board.statusLabel} color={STATUS_COLOR[board.status] ?? "default"} />} />
        <Stat label="Worked today" value={board.workedLabel} />
        <Stat label="Break" value={board.breakLabel} />
        <Stat label="Schedule" value={board.profile.scheduleLabel} />
      </Box>

      <Typography variant="body2" color="text.secondary">
        {board.businessHoursLabel}
        {board.holidayName ? ` · Holiday: ${board.holidayName}` : ""}
      </Typography>

      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
        {!board.checkedIn && (
          <Button variant="contained" disabled={busy || nonWorking} onClick={() => punch("CHECK_IN")}>
            Check in
          </Button>
        )}
        {board.checkedIn && !board.onBreak && (
          <>
            <Button variant="outlined" color="secondary" disabled={busy} onClick={() => punch("BREAK_START")}>
              Start break
            </Button>
            <Button variant="contained" disabled={busy} onClick={() => punch("CHECK_OUT")}>
              Check out
            </Button>
          </>
        )}
        {board.onBreak && (
          <Button variant="contained" disabled={busy} onClick={() => punch("BREAK_END")}>
            End break
          </Button>
        )}
      </Stack>

      {(board.checkInAt || board.checkOutAt) && (
        <Typography variant="body2" color="text.secondary">
          {board.checkInAt ? `In ${board.checkInAt}` : ""}
          {board.checkInAt && board.checkOutAt ? " · " : ""}
          {board.checkOutAt ? `Out ${board.checkOutAt}` : board.checkedIn ? "Still checked in" : ""}
        </Typography>
      )}

      <Divider />
      <Typography variant="subtitle2">Today&apos;s punches</Typography>
      {board.punches.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No punches yet today.
        </Typography>
      ) : (
        <Stack divider={<Divider flexItem />} sx={{ maxWidth: 480 }}>
          {board.punches.map((p) => (
            <Stack key={p.id} direction="row" sx={{ py: 1, justifyContent: "space-between", gap: 2 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {p.kindLabel}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {p.at}
              </Typography>
            </Stack>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

function Stat({ label, value, chip }: { label: string; value: string; chip?: React.ReactNode }) {
  return (
    <Box sx={{ p: 2, border: "1px solid", borderColor: "divider", borderRadius: 2, bgcolor: "background.paper" }}>
      <Typography variant="overline" color="text.secondary">
        {label}
      </Typography>
      {chip ?? (
        <Typography sx={{ fontFamily: "var(--font-heading), Georgia, serif", fontSize: 22, fontWeight: 700, lineHeight: 1.2 }}>
          {value}
        </Typography>
      )}
    </Box>
  );
}

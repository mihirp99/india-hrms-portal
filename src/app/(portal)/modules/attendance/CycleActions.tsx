"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { saveAttendanceProfileAction, settleCycleAction } from "@/modules/attendance/actions";
import type { ScheduleKind } from "@/modules/attendance/rules";

export function ScheduleSelect({
  employeeId,
  scheduleKind,
}: {
  employeeId: string;
  scheduleKind: ScheduleKind;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <Stack spacing={0.5} sx={{ minWidth: 180 }}>
      {error && (
        <Typography variant="caption" color="error">
          {error}
        </Typography>
      )}
      <FormControl size="small" fullWidth>
        <InputLabel id={`sched-${employeeId}`}>Schedule</InputLabel>
        <Select
          labelId={`sched-${employeeId}`}
          label="Schedule"
          value={scheduleKind}
          disabled={busy}
          onChange={(e) => {
            setError(null);
            start(async () => {
              const result = await saveAttendanceProfileAction({
                employeeId,
                scheduleKind: e.target.value as ScheduleKind,
                expectedMinutesPerDay: 540,
              });
              if (result.error) setError(result.error);
              else router.refresh();
            });
          }}
        >
          <MenuItem value="STANDARD">Standard (flexible)</MenuItem>
          <MenuItem value="ROTATIONAL">Rotational / roster</MenuItem>
        </Select>
      </FormControl>
    </Stack>
  );
}

export function SettleButton({ employeeId, cycleKey, disabled }: { employeeId: string; cycleKey: string; disabled?: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
      {error && <Alert severity="error">{error}</Alert>}
      {message && <Alert severity="success">{message}</Alert>}
      <Button
        size="small"
        variant="contained"
        disabled={busy || disabled}
        onClick={() => {
          setError(null);
          setMessage(null);
          start(async () => {
            const result = await settleCycleAction({ employeeId, cycleKey });
            if (result.error) setError(result.error);
            else {
              setMessage(result.message ?? "Settled.");
              router.refresh();
            }
          });
        }}
      >
        Settle cycle to Annual Leave
      </Button>
    </Stack>
  );
}

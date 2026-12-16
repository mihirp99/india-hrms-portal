import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import { daysBetween, ONBOARDING_STATUS_LABELS, OWNER_ROLE_LABELS, TASK_STATUS_LABELS, taskState, type OnboardingStatus, type OwnerRole, type TaskStatus } from "@/modules/onboarding/rules";

const STATUS_COLOR = { NOT_STARTED: "default", IN_PROGRESS: "info", COMPLETED: "success", CANCELLED: "default" } as const;

export function OnboardingStatusChip({ status, size = "small" }: { status: OnboardingStatus; size?: "small" | "medium" }) {
  return <Chip size={size} variant={status === "CANCELLED" ? "outlined" : "filled"} color={STATUS_COLOR[status]} label={ONBOARDING_STATUS_LABELS[status]} />;
}

export function ProgressBar({ percent, label, sublabel }: { percent: number; label: string; sublabel?: ReactNode }) {
  return (
    <Box sx={{ minWidth: 140 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, mb: 0.5 }}>
        <Typography variant="caption" sx={{ fontWeight: 700 }}>
          {percent}%
        </Typography>
        {sublabel && (
          <Typography variant="caption" color="text.secondary">
            {sublabel}
          </Typography>
        )}
      </Box>
      <LinearProgress variant="determinate" value={percent} aria-label={label} color={percent === 100 ? "success" : "primary"} sx={{ height: 8, borderRadius: 4 }} />
    </Box>
  );
}

export function OwnerChip({ role, assigneeName }: { role: OwnerRole; assigneeName?: string | null }) {
  return <Chip size="small" variant="outlined" label={role === "MANAGER" && assigneeName ? `${OWNER_ROLE_LABELS[role]}: ${assigneeName}` : OWNER_ROLE_LABELS[role]} />;
}

/** Done / Skipped / Overdue / Due today / Upcoming, in words as well as colour. */
export function TaskStateChip({ status, dueDate, today }: { status: TaskStatus; dueDate: string; today: string }) {
  const state = taskState({ status, dueDate }, today);
  if (state === "done") return <Chip size="small" color="success" label={TASK_STATUS_LABELS.DONE} />;
  if (state === "skipped") return <Chip size="small" variant="outlined" label={TASK_STATUS_LABELS.SKIPPED} />;
  if (state === "overdue") return <Chip size="small" color="error" label="Overdue" />;
  if (state === "due-today") return <Chip size="small" color="warning" label="Due today" />;
  return <Chip size="small" variant="outlined" color="info" label="Upcoming" />;
}

/** "Today", "in 3 days", "2 days ago" for a joining date. */
export function joiningWhen(joiningDate: string, today: string): string {
  const diff = daysBetween(today, joiningDate);
  if (diff === 0) return "today";
  const n = Math.abs(diff);
  return diff > 0 ? `in ${n} ${n === 1 ? "day" : "days"}` : `${n} ${n === 1 ? "day" : "days"} ago`;
}

export function weekdayDate(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}


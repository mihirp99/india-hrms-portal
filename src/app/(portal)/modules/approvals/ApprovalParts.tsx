import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CheckCircle from "@mui/icons-material/CheckCircle";
import Cancel from "@mui/icons-material/Cancel";
import HourglassTop from "@mui/icons-material/HourglassTop";
import Block from "@mui/icons-material/Block";
import { formatDateTimeIST } from "@/lib/format";
import { STATUS_LABELS, STEP_STATUS_LABELS, type ApprovalStatus, type StepStatus } from "@/modules/approvals/rules";
import type { StepView } from "@/modules/approvals/service";

export const STATUS_COLOR: Record<ApprovalStatus, "warning" | "success" | "error" | "default"> = { PENDING: "warning", APPROVED: "success", REJECTED: "error", CANCELLED: "default" };
const STEP_COLOR: Record<StepStatus, "warning" | "success" | "error" | "default"> = { PENDING: "warning", APPROVED: "success", REJECTED: "error", SKIPPED: "default" };

export function StatusChip({ status }: { status: ApprovalStatus }) {
  return <Chip size="small" color={STATUS_COLOR[status]} variant={status === "CANCELLED" ? "outlined" : "filled"} label={STATUS_LABELS[status]} />;
}

function StepIcon({ status }: { status: StepStatus }) {
  if (status === "APPROVED") return <CheckCircle color="success" fontSize="small" aria-hidden />;
  if (status === "REJECTED") return <Cancel color="error" fontSize="small" aria-hidden />;
  if (status === "SKIPPED") return <Block color="disabled" fontSize="small" aria-hidden />;
  return <HourglassTop color="warning" fontSize="small" aria-hidden />;
}

/** Compact one-line progress for list rows: one chip per step. */
export function StepChips({ steps, requestStatus, currentStep }: { steps: StepView[]; requestStatus: ApprovalStatus; currentStep: number }) {
  return (
    <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75 }} aria-label="Approval steps">
      {steps.map((s) => (
        <Chip
          key={s.stepOrder}
          size="small"
          variant={s.status === "PENDING" && requestStatus === "PENDING" && s.stepOrder === currentStep ? "filled" : "outlined"}
          color={STEP_COLOR[s.status]}
          icon={<StepIcon status={s.status} />}
          label={`${s.stepOrder}. ${s.approverLabel} - ${s.status === "PENDING" && requestStatus === "PENDING" && s.stepOrder !== currentStep ? "Not started" : STEP_STATUS_LABELS[s.status]}`}
          sx={{ maxWidth: "100%" }}
        />
      ))}
    </Stack>
  );
}

/** Full vertical timeline for the detail page. */
export function StepTimeline({ steps, requestStatus, currentStep }: { steps: StepView[]; requestStatus: ApprovalStatus; currentStep: number }) {
  return (
    <Stack component="ol" spacing={0} sx={{ listStyle: "none", m: 0, p: 0 }} aria-label="Approval steps">
      {steps.map((s, index) => {
        const waiting = s.status === "PENDING" && requestStatus === "PENDING";
        const active = waiting && s.stepOrder === currentStep;
        return (
          <Box component="li" key={s.stepOrder} sx={{ display: "flex", gap: 1.5, position: "relative", pb: index === steps.length - 1 ? 0 : 2.5 }}>
            {index < steps.length - 1 && <Box aria-hidden sx={{ position: "absolute", left: 11, top: 28, bottom: 4, width: 2, bgcolor: "divider" }} />}
            <Box sx={{ pt: 0.25 }}>
              <StepIcon status={s.status} />
            </Box>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
                <Typography sx={{ fontWeight: 700 }}>
                  Step {s.stepOrder}: {s.approverLabel}
                </Typography>
                <Chip size="small" color={STEP_COLOR[s.status]} variant={active || s.status !== "PENDING" ? "filled" : "outlined"} label={waiting && !active ? "Not started" : STEP_STATUS_LABELS[s.status]} />
                {s.isOverride && <Chip size="small" color="info" variant="outlined" label="Admin override" />}
              </Box>
              {s.decidedAt && (
                <Typography variant="body2" color="text.secondary">
                  {s.status === "APPROVED" ? "Approved" : "Rejected"} by {s.decidedByName ?? "a user who no longer exists"} on {formatDateTimeIST(s.decidedAt)} IST
                </Typography>
              )}
              {s.comment && (
                <Typography variant="body2" sx={{ mt: 0.75, p: 1.25, bgcolor: "#faf7f1", borderRadius: 1.5, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
                  &ldquo;{s.comment}&rdquo;
                </Typography>
              )}
              {s.status === "SKIPPED" && (
                <Typography variant="body2" color="text.secondary">
                  Not needed because the request was {requestStatus === "CANCELLED" ? "cancelled" : "rejected"} earlier.
                </Typography>
              )}
            </Box>
          </Box>
        );
      })}
    </Stack>
  );
}

import Chip from "@mui/material/Chip";
import type { RegularisationStatus } from "@/modules/regularisation/rules";
import { STATUS_LABELS } from "@/modules/regularisation/rules";

const COLOR: Record<RegularisationStatus, "default" | "success" | "warning" | "error" | "info"> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "error",
  CANCELLED: "default",
};

export function StatusChip({ status }: { status: RegularisationStatus }) {
  return <Chip size="small" label={STATUS_LABELS[status]} color={COLOR[status]} />;
}

import Chip from "@mui/material/Chip";
import { WFH_STATUS_LABELS, type WfhStatus } from "@/modules/wfh/rules";

const STATUS_COLOR: Record<WfhStatus, "warning" | "success" | "error" | "default"> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "error",
  CANCELLED: "default",
};

export function WfhStatusChip({ status }: { status: WfhStatus }) {
  return <Chip size="small" color={STATUS_COLOR[status]} variant={status === "CANCELLED" ? "outlined" : "filled"} label={WFH_STATUS_LABELS[status]} />;
}

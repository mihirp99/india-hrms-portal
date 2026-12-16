import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { initialsOf } from "@/modules/employees/rules";
import { STATUS_LABELS, type EmployeeStatus } from "@/modules/employees/schema";

const STATUS_COLOR = { ACTIVE: "success", ON_NOTICE: "warning", EXITED: "default" } as const;

export function StatusChip({ status, size = "small" }: { status: EmployeeStatus; size?: "small" | "medium" }) {
  return <Chip size={size} variant="outlined" color={STATUS_COLOR[status]} label={STATUS_LABELS[status]} />;
}

export function PersonAvatar({ firstName, lastName, size = 36 }: { firstName: string; lastName: string; size?: number }) {
  return (
    <Avatar sx={{ width: size, height: size, fontSize: size * 0.4, bgcolor: "secondary.main", color: "secondary.contrastText", fontWeight: 700 }} aria-hidden>
      {initialsOf({ firstName, lastName })}
    </Avatar>
  );
}

/** A label and value, stacked on small screens and side by side from "sm". */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box sx={{ display: "flex", gap: { xs: 0, sm: 2 }, flexDirection: { xs: "column", sm: "row" }, py: 1, borderBottom: 1, borderColor: "divider", "&:last-child": { borderBottom: 0 } }}>
      <Typography variant="body2" color="text.secondary" sx={{ width: { sm: 200 }, flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography variant="body2" component="div" sx={{ fontWeight: 600, overflowWrap: "anywhere", whiteSpace: "pre-line" }}>
        {children}
      </Typography>
    </Box>
  );
}

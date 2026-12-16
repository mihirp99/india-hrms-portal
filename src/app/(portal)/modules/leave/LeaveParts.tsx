import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import { formatDateRange, formatDays, formatNumber, HALF_LABELS, STATUS_LABELS, type LeaveHalf, type LeaveStatus } from "@/modules/leave/rules";
import type { BalanceCard as BalanceCardData } from "@/modules/leave/queries";

const STATUS_COLOR: Record<LeaveStatus, "warning" | "success" | "error" | "default"> = { PENDING: "warning", APPROVED: "success", REJECTED: "error", CANCELLED: "default" };

export function LeaveStatusChip({ status }: { status: LeaveStatus }) {
  return <Chip size="small" color={STATUS_COLOR[status]} variant={status === "CANCELLED" ? "outlined" : "filled"} label={STATUS_LABELS[status]} />;
}

/** "22 Dec to 24 Dec 2026", with a note for half days. */
export function describeRange(r: { startDate: string; endDate: string; startHalf: LeaveHalf; endHalf: LeaveHalf }): { range: string; note: string | null } {
  const range = formatDateRange(r.startDate, r.endDate);
  if (r.startDate === r.endDate) return { range, note: r.startHalf === "FULL" ? null : HALF_LABELS[r.startHalf] };
  const parts: string[] = [];
  if (r.startHalf !== "FULL") parts.push(`first day: ${HALF_LABELS[r.startHalf].toLowerCase()}`);
  if (r.endHalf !== "FULL") parts.push(`last day: ${HALF_LABELS[r.endHalf].toLowerCase()}`);
  return { range, note: parts.length ? parts.join(", ") : null };
}

export function BalanceCard({ card, year }: { card: BalanceCardData; year: number }) {
  const isEvent = card.accrualMode === "EVENT";
  const total = card.summary.granted + card.summary.accrued + card.summary.carriedForward + Math.max(0, card.summary.adjusted);
  const used = card.summary.used;
  const percent = total > 0 ? Math.min(100, Math.max(0, ((used + card.pending) / total) * 100)) : 0;
  const low = !isEvent && card.available <= 0 && !card.allowNegativeBalance && card.advanceDaysAllowed === 0 && (card.annualQuota > 0 || card.summary.balance !== 0);
  const rule = isEvent
    ? `Leave per event: ${card.entitlementDaysPerEvent !== null ? formatDays(card.entitlementDaysPerEvent) : "see rules"} each time. No yearly balance.`
    : card.accrualMode === "MONTHLY"
      ? `Earned ${formatDays(card.accrualPerMonth)} at each month end${card.maxAccumulation !== null ? `, never above ${formatDays(card.maxAccumulation)}` : ""}${card.advanceDaysAllowed > 0 ? `, up to ${formatDays(card.advanceDaysAllowed)} can be taken in advance` : ""}.`
      : null;
  return (
    <Card variant="outlined" component="section" aria-label={`${card.name} balance for ${year}`} sx={{ height: "100%", opacity: card.isActive ? 1 : 0.75 }}>
      <CardContent>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, mb: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>
            {card.name}
          </Typography>
          <Box sx={{ display: "flex", gap: 0.5, flexShrink: 0 }}>
            {isEvent && <Chip size="small" variant="outlined" label="Per event" />}
            {!card.isPaid && <Chip size="small" variant="outlined" label="Unpaid" />}
            {!card.isActive && <Chip size="small" variant="outlined" label="Inactive" />}
          </Box>
        </Box>
        {isEvent ? (
          <>
            <Typography component="p" sx={{ fontSize: 28, fontWeight: 800, lineHeight: 1.1 }} aria-label={`${card.entitlementDaysPerEvent ?? 0} days per event`}>
              {formatNumber(card.entitlementDaysPerEvent ?? 0)}
              <Typography component="span" color="text.secondary" sx={{ fontSize: 14, fontWeight: 500, ml: 0.75 }}>
                days per event
              </Typography>
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
              {card.eventsUsed === 0 ? "Not used yet" : `Used ${card.eventsUsed} time${card.eventsUsed === 1 ? "" : "s"}, ${formatDays(card.eventDaysUsed)} (pending or approved)`}
            </Typography>
          </>
        ) : (
          <>
            <Typography component="p" sx={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1, color: card.available < 0 || low ? "error.main" : "text.primary" }} aria-label={`${formatDays(card.available)} available`}>
              {formatNumber(card.available)}
              <Typography component="span" color="text.secondary" sx={{ fontSize: 14, fontWeight: 500, ml: 0.75 }}>
                {Math.abs(card.available) === 1 ? "day available" : "days available"}
              </Typography>
            </Typography>
            <LinearProgress variant="determinate" value={percent} sx={{ my: 1.5, height: 6, borderRadius: 3 }} aria-label="Share of the balance used or waiting" color={low ? "error" : "primary"} />
            <Typography variant="body2" color="text.secondary">
              {card.summary.accrued !== 0 ? `Earned ${formatDays(card.summary.accrued)}` : `Granted ${formatDays(card.summary.granted)}`}
              {card.summary.carriedForward !== 0 ? ` · Carried forward ${formatDays(card.summary.carriedForward)}` : ""} · Used {formatDays(used)}
              {card.pending > 0 ? ` · ${formatDays(card.pending)} waiting for approval` : ""}
              {card.summary.adjusted !== 0 ? ` · Adjusted ${card.summary.adjusted > 0 ? "+" : ""}${formatDays(card.summary.adjusted)}` : ""}
            </Typography>
            {card.summary.granted === 0 && card.summary.accrued === 0 && card.summary.carriedForward === 0 && card.annualQuota === 0 && card.accrualMode === "UPFRONT" && (
              <Typography variant="caption" color="text.secondary">
                No yearly quota. HR adds days to this balance when they are earned.
              </Typography>
            )}
          </>
        )}
        {rule && (
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>
            {rule}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Box sx={{ display: "flex", gap: 2, flexDirection: { xs: "column", sm: "row" } }}>
      <Typography variant="body2" color="text.secondary" sx={{ width: { sm: 170 }, flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: "anywhere", whiteSpace: "pre-line" }} component="div">
        {children}
      </Typography>
    </Box>
  );
}

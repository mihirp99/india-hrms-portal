import type { Role } from "@/lib/rbac/roles";
import { PUNCH_KIND_LABELS, type PunchKind, validatePunchTransition, computeWorkedMinutes, istToday, isIsoDate } from "@/modules/attendance/rules";
import { addDays } from "@/modules/leave/rules";

export type { PunchKind };

/** How far back a Staff person may regularise without HR/Admin. */
export const MAX_BACKDATE_DAYS = 30;

export const STATUS_LABELS = {
  PENDING: "Waiting for approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
} as const;

export type RegularisationStatus = keyof typeof STATUS_LABELS;

export const PUNCH_KINDS = ["CHECK_IN", "CHECK_OUT", "BREAK_START", "BREAK_END"] as const satisfies readonly PunchKind[];

export { PUNCH_KIND_LABELS };

export function canManageRegularisation(role: string): boolean {
  return role === "HR" || role === "SUPER_ADMIN";
}

/** Combine an IST calendar date (YYYY-MM-DD) and wall-clock HH:MM into a Date (Asia/Kolkata, UTC+5:30). */
export function istDateAndTime(date: string, hhmm: string): Date | null {
  if (!isIsoDate(date) || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (h! > 23 || m! > 59) return null;
  const d = new Date(`${date}T${hhmm}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** IST HH:MM from a Date. */
export function istHhmm(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("hour")}:${get("minute")}`;
}

export interface RequestedPunch {
  kind: PunchKind;
  punchedAt: Date;
}

/**
 * Validates the requested punch list against optional existing punches for that day.
 * Returns a friendly error, or null when the sequence is allowed.
 */
export function validateRequestedPunches(
  existing: readonly { kind: PunchKind; punchedAt: Date }[],
  requested: readonly RequestedPunch[],
  date: string,
): string | null {
  if (requested.length === 0) return "Add at least one punch to correct.";
  if (requested.length > 8) return "You can request at most 8 punches in one regularisation.";

  const sorted = [...requested].sort((a, b) => a.punchedAt.getTime() - b.punchedAt.getTime());
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i] !== requested[i]) return "List punches in time order (earliest first).";
  }

  for (const p of requested) {
    const day = istToday(p.punchedAt);
    if (day !== date) return `Every punch time must fall on ${date} (India Standard Time).`;
  }

  const applied: { kind: PunchKind; punchedAt: Date }[] = [...existing];
  for (const p of requested) {
    const state = computeWorkedMinutes(applied, p.punchedAt, true);
    const err = validatePunchTransition(
      { checkedIn: state.checkedIn, onBreak: state.onBreak, checkedOut: !!state.checkOutAt && !state.checkedIn },
      p.kind,
    );
    if (err) return `${PUNCH_KIND_LABELS[p.kind]} at ${istHhmm(p.punchedAt)}: ${err}`;
    applied.push(p);
  }
  return null;
}

export function checkDateAllowed(input: { date: string; today: string; actorCanManage: boolean }): string | null {
  if (!isIsoDate(input.date)) return "Choose a valid date.";
  if (input.date > input.today) return "You cannot regularise a future day.";
  if (!input.actorCanManage) {
    const earliest = addDays(input.today, -MAX_BACKDATE_DAYS);
    if (input.date < earliest) return `Employees can only regularise the last ${MAX_BACKDATE_DAYS} days. Ask HR for older corrections.`;
  }
  return null;
}

export function checkCancel(input: {
  status: RegularisationStatus;
  actorIsOwner: boolean;
  actorRole: Role;
}): { ok: true } | { ok: false; error: string } {
  if (input.status !== "PENDING") return { ok: false, error: "Only a request that is still waiting can be cancelled." };
  if (!input.actorIsOwner && !canManageRegularisation(input.actorRole)) {
    return { ok: false, error: "Only the person who raised this request, or HR / Admin, can cancel it." };
  }
  return { ok: true };
}

export function formatPunchList(punches: readonly { kind: PunchKind; punchedAt: Date }[]): string {
  return punches.map((p) => `${PUNCH_KIND_LABELS[p.kind]} ${istHhmm(p.punchedAt)}`).join(", ");
}

/**
 * Pure attendance rules (SolidCAM Leave and Attendance Policy). No database, no server-only.
 * Weekly offs reuse leave's isWeeklyOff (Sundays + 2nd/4th Saturdays). Attendance cycle is 25th–24th.
 */

import { ATTENDANCE_CYCLE, isWeeklyOff, istToday, isIsoDate, addDays } from "@/modules/leave/rules";

export { ATTENDANCE_CYCLE, isWeeklyOff, istToday, isIsoDate };

export type ScheduleKind = "STANDARD" | "ROTATIONAL";
export type DayStatus = "OPEN" | "PRESENT" | "HALF_DAY" | "ABSENT" | "ON_LEAVE" | "WEEKLY_OFF" | "HOLIDAY";
export type PunchKind = "CHECK_IN" | "CHECK_OUT" | "BREAK_START" | "BREAK_END";
export type PunchSource = "SELF" | "ADMIN" | "SYSTEM" | "REGULARISATION";

export const SCHEDULE_LABELS: Record<ScheduleKind, string> = {
  STANDARD: "Fixed hours",
  ROTATIONAL: "Rotational / roster",
};

export const DAY_STATUS_LABELS: Record<DayStatus, string> = {
  OPEN: "In progress",
  PRESENT: "Present",
  HALF_DAY: "Half day",
  ABSENT: "Absent",
  ON_LEAVE: "On leave",
  WEEKLY_OFF: "Weekly off",
  HOLIDAY: "Holiday",
};

export const PUNCH_KIND_LABELS: Record<PunchKind, string> = {
  CHECK_IN: "Check in",
  CHECK_OUT: "Check out",
  BREAK_START: "Break start",
  BREAK_END: "Break end",
};

/** One working day is 8 hours. There is no separate shift type. */
export const DEFAULT_EXPECTED_MINUTES = 480;
/** Full day credit needs at least 6 hours worked. */
export const FULL_DAY_MIN_MINUTES = 360;
/** Between 4h and 6h on a full-day roster → 0.5 Annual Leave. */
export const HALF_DAY_MIN_MINUTES = 240;
/** 8 hours of monthly deficit → 1 Annual Leave; 4 hours → 0.5. */
export const CYCLE_DEFICIT_PER_FULL_LEAVE_DAY = 480;
export const CYCLE_DEFICIT_PER_HALF_LEAVE_DAY = 240;
/** Default unpaid break when none is punched (policy lunch 45 minutes). */
export const DEFAULT_BREAK_MINUTES = 45;
/** Business hours shown in the UI (IST). */
export const BUSINESS_HOURS_LABEL = "10:00 a.m. – 6:00 p.m. IST (Mon–Fri and odd Saturdays)";

export interface CycleRange {
  key: string;
  start: string;
  end: string;
  label: string;
}

/** The attendance cycle that contains `iso` (25th of month N → 24th of month N+1). */
export function cycleContaining(iso: string): CycleRange {
  if (!isIsoDate(iso)) throw new Error("Invalid date.");
  const day = Number(iso.slice(8, 10));
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  let startY = y;
  let startM = m;
  if (day < ATTENDANCE_CYCLE.startDay) {
    startM -= 1;
    if (startM < 1) {
      startM = 12;
      startY -= 1;
    }
  }
  const start = `${startY}-${String(startM).padStart(2, "0")}-${String(ATTENDANCE_CYCLE.startDay).padStart(2, "0")}`;
  let endY = startY;
  let endM = startM + 1;
  if (endM > 12) {
    endM = 1;
    endY += 1;
  }
  const end = `${endY}-${String(endM).padStart(2, "0")}-${String(ATTENDANCE_CYCLE.endDay).padStart(2, "0")}`;
  return { key: `${start}_${end}`, start, end, label: `${formatCycleDay(start)} – ${formatCycleDay(end)}` };
}

export function cyclesBackFrom(iso: string, count: number): CycleRange[] {
  const out: CycleRange[] = [];
  let cursor = iso;
  for (let i = 0; i < count; i++) {
    const c = cycleContaining(cursor);
    out.push(c);
    cursor = addDays(c.start, -1);
  }
  return out;
}

function formatCycleDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

export function listDatesInclusive(from: string, to: string): string[] {
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) return [];
  const out: string[] = [];
  let cur = from;
  while (cur <= to) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

/** IST wall-clock parts for a Date. */
export function istParts(now: Date = new Date()): { date: string; hours: number; minutes: number; seconds: number; hhmm: string } {
  const date = istToday(now);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const hours = get("hour");
  const minutes = get("minute");
  const seconds = get("second");
  return { date, hours, minutes, seconds, hhmm: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}` };
}

export function formatMinutes(total: number): string {
  const m = Math.max(0, Math.round(total));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}m`;
  if (r === 0) return `${h}h`;
  return `${h}h ${r}m`;
}

export function minutesBetween(a: Date, b: Date): number {
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));
}

export interface PunchLike {
  kind: PunchKind;
  punchedAt: Date;
}

/**
 * Worked minutes from an ordered punch list.
 * Pairs CHECK_IN→CHECK_OUT and BREAK_START→BREAK_END. Open break subtracts until `now`.
 * Open check-in (no check-out yet) counts until `now` when `includeOpen` is true.
 */
export function computeWorkedMinutes(punches: readonly PunchLike[], now: Date, includeOpen = true): { workedMinutes: number; breakMinutes: number; checkInAt: Date | null; checkOutAt: Date | null; onBreak: boolean; checkedIn: boolean } {
  const sorted = [...punches].sort((x, y) => x.punchedAt.getTime() - y.punchedAt.getTime());
  let worked = 0;
  let breaks = 0;
  let checkInAt: Date | null = null;
  let checkOutAt: Date | null = null;
  let openIn: Date | null = null;
  let openBreak: Date | null = null;
  let onBreak = false;

  for (const p of sorted) {
    if (p.kind === "CHECK_IN") {
      if (!checkInAt) checkInAt = p.punchedAt;
      if (!openIn) openIn = p.punchedAt;
      checkOutAt = null;
    } else if (p.kind === "CHECK_OUT" && openIn) {
      worked += minutesBetween(openIn, p.punchedAt);
      openIn = null;
      checkOutAt = p.punchedAt;
    } else if (p.kind === "BREAK_START" && !openBreak) {
      openBreak = p.punchedAt;
      onBreak = true;
    } else if (p.kind === "BREAK_END" && openBreak) {
      breaks += minutesBetween(openBreak, p.punchedAt);
      openBreak = null;
      onBreak = false;
    }
  }

  if (includeOpen && openIn) {
    const end = openBreak && openBreak > openIn ? openBreak : now;
    worked += minutesBetween(openIn, end);
  }
  if (includeOpen && openBreak) {
    breaks += minutesBetween(openBreak, now);
  }

  const net = Math.max(0, worked - breaks);
  return { workedMinutes: net, breakMinutes: breaks, checkInAt, checkOutAt, onBreak, checkedIn: openIn !== null };
}

export interface DayClassificationInput {
  date: string;
  isWeeklyOff: boolean;
  isHoliday: boolean;
  onApprovedLeave: boolean;
  scheduleKind: ScheduleKind;
  workedMinutes: number;
  checkedIn: boolean;
  checkedOut: boolean;
  /** When true, treat an unfinished working day as OPEN instead of ABSENT. */
  dayIsToday: boolean;
}

/**
 * Derive the day status from calendar + punches.
 * Non-working days win over punches. Rotational day-leave charge is separate (see dayLeaveCharge).
 */
export function classifyDay(input: DayClassificationInput): { status: DayStatus; dayLeaveCharge: number; deficitMinutes: number; expectedMinutes: number | null } {
  if (input.onApprovedLeave) {
    return { status: "ON_LEAVE", dayLeaveCharge: 0, deficitMinutes: 0, expectedMinutes: null };
  }
  if (input.isHoliday) {
    return { status: "HOLIDAY", dayLeaveCharge: 0, deficitMinutes: 0, expectedMinutes: null };
  }
  if (input.isWeeklyOff) {
    return { status: "WEEKLY_OFF", dayLeaveCharge: 0, deficitMinutes: 0, expectedMinutes: null };
  }

  const expected = input.scheduleKind === "ROTATIONAL" ? DEFAULT_EXPECTED_MINUTES : DEFAULT_EXPECTED_MINUTES;
  const deficit = input.scheduleKind === "ROTATIONAL" ? Math.max(0, expected - input.workedMinutes) : 0;

  if (input.dayIsToday && input.checkedIn && !input.checkedOut) {
    return { status: "OPEN", dayLeaveCharge: 0, deficitMinutes: deficit, expectedMinutes: expected };
  }

  // A finished check-out is classified from the hours worked, even when that is under a minute.
  if (!input.checkedOut && (!input.checkedIn || input.workedMinutes <= 0)) {
    const charge = input.scheduleKind === "ROTATIONAL" && !input.dayIsToday ? 1 : 0;
    return { status: input.dayIsToday ? "OPEN" : "ABSENT", dayLeaveCharge: charge, deficitMinutes: input.dayIsToday ? 0 : expected, expectedMinutes: expected };
  }

  if (input.scheduleKind === "ROTATIONAL") {
    if (input.workedMinutes >= FULL_DAY_MIN_MINUTES) {
      return { status: "PRESENT", dayLeaveCharge: 0, deficitMinutes: deficit, expectedMinutes: expected };
    }
    if (input.workedMinutes > HALF_DAY_MIN_MINUTES) {
      return { status: "HALF_DAY", dayLeaveCharge: 0.5, deficitMinutes: deficit, expectedMinutes: expected };
    }
    return { status: "ABSENT", dayLeaveCharge: 1, deficitMinutes: deficit, expectedMinutes: expected };
  }

  // Fixed hours: presence is based on having checked in; half-day if under 4 hours after checkout.
  if (input.workedMinutes < HALF_DAY_MIN_MINUTES && input.checkedOut) {
    return { status: "HALF_DAY", dayLeaveCharge: 0, deficitMinutes: 0, expectedMinutes: expected };
  }
  return { status: "PRESENT", dayLeaveCharge: 0, deficitMinutes: 0, expectedMinutes: expected };
}

/** Convert accumulated deficit minutes in a cycle to Annual Leave days (8h→1, 4h→0.5), rounded down to 0.5. */
export function leaveDaysFromDeficitMinutes(deficitMinutes: number): number {
  if (deficitMinutes < CYCLE_DEFICIT_PER_HALF_LEAVE_DAY) return 0;
  const halves = Math.floor(deficitMinutes / CYCLE_DEFICIT_PER_HALF_LEAVE_DAY);
  return halves * 0.5;
}

export function settlementIdempotencyKey(employeeId: string, cycleKey: string): string {
  return `settle:${employeeId}:${cycleKey}`;
}

export function nextAllowedPunch(lastKind: PunchKind | null, onBreak: boolean, checkedIn: boolean): PunchKind[] {
  if (!checkedIn) return ["CHECK_IN"];
  if (onBreak) return ["BREAK_END"];
  const options: PunchKind[] = ["BREAK_START", "CHECK_OUT"];
  if (lastKind === "CHECK_OUT") return ["CHECK_IN"];
  return options;
}

export function validatePunchTransition(state: { checkedIn: boolean; onBreak: boolean; checkedOut: boolean }, kind: PunchKind): string | null {
  if (kind === "CHECK_IN") {
    if (state.checkedIn && !state.checkedOut) return "You are already checked in.";
    return null;
  }
  if (kind === "CHECK_OUT") {
    if (!state.checkedIn || state.checkedOut) return "Check in before you check out.";
    if (state.onBreak) return "End your break before checking out.";
    return null;
  }
  if (kind === "BREAK_START") {
    if (!state.checkedIn || state.checkedOut) return "Check in before starting a break.";
    if (state.onBreak) return "A break is already in progress.";
    return null;
  }
  if (kind === "BREAK_END") {
    if (!state.onBreak) return "No break is in progress.";
    return null;
  }
  return "Unknown punch.";
}

export function canManageAttendance(role: string): boolean {
  return role === "HR" || role === "SUPER_ADMIN";
}

/** HR sees everyone's attendance and a Reporting Manager sees their direct reports. */
export function canViewTeamAttendance(role: string): boolean {
  return canManageAttendance(role) || role === "REPORTING_MANAGER";
}

export function parseCycleKey(key: string): CycleRange | null {
  const m = /^(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$/.exec(key);
  if (!m || !isIsoDate(m[1]) || !isIsoDate(m[2])) return null;
  return cycleContaining(m[1]).key === key ? cycleContaining(m[1]) : { key, start: m[1], end: m[2], label: `${formatCycleDay(m[1])} – ${formatCycleDay(m[2])}` };
}


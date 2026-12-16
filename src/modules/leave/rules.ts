/**
 * Business rules of Leave management. PURE functions: no database, no `server-only`, no React, so `npm test`
 * covers them and the Apply dialog can run the very same checks live in the browser. The server runs them
 * again on submit; what the browser shows is never trusted.
 *
 * Dates are plain calendar days written "YYYY-MM-DD" (no time, no time zone). "Today" is always passed in
 * (see istToday) so the rules never depend on the machine clock.
 */

// ------------------------------------------------------------------ configuration

/**
 * Weekly offs, as JavaScript weekdays (0 = Sunday ... 6 = Saturday). Default: Saturday and Sunday.
 *
 * NOTE: the Company settings module (owner: Vaibhav, key `settings`, "working days") will own this later. Until it
 * exists this is the ONE place that defines the weekly offs for leave. When Settings is built, replace this constant
 * with a read from there in src/modules/leave/calendar.ts and pass it as `weeklyOffs`; nothing else needs to change.
 */
export const WEEKLY_OFF_DAYS: readonly number[] = [0, 6];

/** How far in the past a leave may start (sick leave is often applied for afterwards). */
export const MAX_BACKDATE_DAYS = 30;
/** The longest single request, in calendar days. */
export const MAX_RANGE_DAYS = 366;
/** Leave can be requested up to the end of next year (balances are only granted until then). */
export const MAX_YEARS_AHEAD = 1;
export const MAX_REASON_LENGTH = 500;

export type LeaveHalf = "FULL" | "FIRST_HALF" | "SECOND_HALF";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type EntryKind = "GRANT" | "DEBIT" | "REVERSAL" | "ADJUSTMENT" | "CARRY_FORWARD" | "EXPIRE";
export type GenderValue = "FEMALE" | "MALE" | "OTHER" | "PREFER_NOT_TO_SAY";

export const HALF_LABELS: Record<LeaveHalf, string> = { FULL: "Full day", FIRST_HALF: "First half (morning)", SECOND_HALF: "Second half (afternoon)" };
export const STATUS_LABELS: Record<LeaveStatus, string> = { PENDING: "Pending", APPROVED: "Approved", REJECTED: "Rejected", CANCELLED: "Cancelled" };
export const ENTRY_KIND_LABELS: Record<EntryKind, string> = {
  GRANT: "Yearly grant",
  DEBIT: "Leave taken",
  REVERSAL: "Leave cancelled (returned)",
  ADJUSTMENT: "Manual adjustment",
  CARRY_FORWARD: "Carried forward",
  EXPIRE: "Expired",
};
export const GENDER_LABELS: Record<GenderValue, string> = { FEMALE: "Women", MALE: "Men", OTHER: "Other", PREFER_NOT_TO_SAY: "Prefer not to say" };

// ------------------------------------------------------------------ dates

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function utc(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

export function addDays(iso: string, days: number): string {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Calendar days from `a` to `b` (negative when b is earlier). */
export function diffDays(a: string, b: string): number {
  return Math.round((utc(b).getTime() - utc(a).getTime()) / 86_400_000);
}

export function weekday(iso: string): number {
  return utc(iso).getUTCDay();
}

export function yearOf(iso: string): number {
  return Number.parseInt(iso.slice(0, 4), 10);
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

export function eachDate(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = start; d <= end && out.length <= MAX_RANGE_DAYS + 1; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Today's calendar date in India (IST), whatever the server's own time zone is. */
export function istToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** A database DATE (UTC midnight) to "YYYY-MM-DD". */
export function dbDateToIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isoToDbDate(iso: string): Date {
  return utc(iso);
}

const longDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const weekdayDate = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function formatIsoDate(iso: string): string {
  return longDate.format(utc(iso));
}

export function formatIsoWeekday(iso: string): string {
  return weekdayDate.format(utc(iso));
}

/** "22 Dec 2026" for one day, "22 Dec to 24 Dec 2026" within a year, full dates across years. */
export function formatDateRange(start: string, end: string): string {
  if (start === end) return formatIsoDate(start);
  return yearOf(start) === yearOf(end) ? `${shortDate.format(utc(start))} to ${formatIsoDate(end)}` : `${formatIsoDate(start)} to ${formatIsoDate(end)}`;
}

/** "1 day", "0.5 day", "2.5 days". */
export function formatDays(days: number): string {
  const n = round1(days);
  return `${Number.isInteger(n) ? n : n.toFixed(1)} ${Math.abs(n) > 0 && Math.abs(n) <= 1 ? "day" : "days"}`;
}

export function round1(n: number): number {
  return Math.round(n * 10 + (n < 0 ? -1e-9 : 1e-9)) / 10;
}

export function roundToHalf(n: number): number {
  return Math.round(n * 2 + (n < 0 ? -1e-9 : 1e-9)) / 2;
}

// ------------------------------------------------------------------ types

export interface LeaveTypeRules {
  name: string;
  annualQuota: number;
  allowHalfDay: boolean;
  allowNegativeBalance: boolean;
  maxConsecutiveDays: number | null;
  minNoticeDays: number;
  requiresReasonAlways: boolean;
  attachmentRequiredAfterDays: number | null;
  countWeekendsAndHolidays: boolean;
  applicableGender: GenderValue | null;
  isActive?: boolean;
}

// ------------------------------------------------------------------ half days and day counting

export type HalfCheck = { ok: true; startHalf: LeaveHalf; endHalf: LeaveHalf } | { ok: false; error: string };

/**
 * Half-day rules:
 *  - one day: it can be a full day, the first half or the second half. (The end half is stored equal to the start half.)
 *  - several days: the first day may start in the second half (you work the morning), the last day may end in the
 *    first half (you are back after lunch). A "first half only" start or a "second half only" end would leave a gap
 *    in the middle of the leave, so they are refused.
 */
export function normaliseHalves(startDate: string, endDate: string, startHalf: LeaveHalf, endHalf: LeaveHalf): HalfCheck {
  if (startDate === endDate) {
    if (endHalf !== "FULL" && endHalf !== startHalf) return { ok: false, error: "For a single day choose one option: a full day, the first half or the second half." };
    return { ok: true, startHalf, endHalf: startHalf };
  }
  if (startHalf === "FIRST_HALF") return { ok: false, error: "On a leave of several days the first day can be a full day or start in the second half. For a morning-only leave choose a single day." };
  if (endHalf === "SECOND_HALF") return { ok: false, error: "On a leave of several days the last day can be a full day or end in the first half. For an afternoon-only leave choose a single day." };
  return { ok: true, startHalf, endHalf };
}

export interface DayLine {
  date: string;
  /** Leave days charged for this calendar day: 0, 0.5 or 1. */
  value: number;
  skipped?: "weekly-off" | "holiday";
}

export interface CountInput {
  startDate: string;
  endDate: string;
  startHalf: LeaveHalf;
  endHalf: LeaveHalf;
  holidays: ReadonlySet<string>;
  /** The leave type's countWeekendsAndHolidays: true = every calendar day counts (no sandwich skipping). */
  countOffDays?: boolean;
  weeklyOffs?: readonly number[];
}

export type CountResult = { ok: true; days: number; byYear: Record<string, number>; lines: DayLine[]; startHalf: LeaveHalf; endHalf: LeaveHalf } | { ok: false; error: string };

/**
 * Counts the leave days of a date range: weekly offs and holidays are skipped unless the type counts them, a half
 * day on the first or last day counts 0.5 (and only when that day is a working day), and the total is split by
 * leave year (calendar year) so a request across 31 Dec / 1 Jan is checked against each year's balance.
 */
export function countLeaveDays(input: CountInput): CountResult {
  const { startDate, endDate } = input;
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) return { ok: false, error: "Choose a valid start and end date." };
  if (endDate < startDate) return { ok: false, error: "The end date cannot be before the start date." };
  if (diffDays(startDate, endDate) + 1 > MAX_RANGE_DAYS) return { ok: false, error: `A single request can cover at most ${MAX_RANGE_DAYS} days.` };
  const halves = normaliseHalves(startDate, endDate, input.startHalf, input.endHalf);
  if (!halves.ok) return halves;

  const offs = input.weeklyOffs ?? WEEKLY_OFF_DAYS;
  const lines: DayLine[] = [];
  const byYear: Record<string, number> = {};
  let total = 0;
  for (const date of eachDate(startDate, endDate)) {
    let skipped: DayLine["skipped"];
    if (!input.countOffDays) {
      if (input.holidays.has(date)) skipped = "holiday";
      else if (offs.includes(weekday(date))) skipped = "weekly-off";
    }
    let value = skipped ? 0 : 1;
    if (value > 0) {
      if (startDate === endDate) value = halves.startHalf === "FULL" ? 1 : 0.5;
      else if (date === startDate && halves.startHalf !== "FULL") value = 0.5;
      else if (date === endDate && halves.endHalf !== "FULL") value = 0.5;
    }
    lines.push({ date, value, ...(skipped ? { skipped } : {}) });
    if (value > 0) {
      const key = String(yearOf(date));
      byYear[key] = round1((byYear[key] ?? 0) + value);
      total += value;
    }
  }
  return { ok: true, days: round1(total), byYear, lines, startHalf: halves.startHalf, endHalf: halves.endHalf };
}

// ------------------------------------------------------------------ overlap

export interface RangeLike {
  startDate: string;
  endDate: string;
  startHalf: LeaveHalf;
  endHalf: LeaveHalf;
}

/** Which halves (1 = morning, 2 = afternoon) of each calendar day a request occupies. */
function occupancy(range: RangeLike): Map<string, Set<1 | 2>> {
  const map = new Map<string, Set<1 | 2>>();
  const halfSet = (h: LeaveHalf): Set<1 | 2> => (h === "FIRST_HALF" ? new Set([1]) : h === "SECOND_HALF" ? new Set([2]) : new Set([1, 2]));
  for (const date of eachDate(range.startDate, range.endDate)) {
    if (range.startDate === range.endDate) map.set(date, halfSet(range.startHalf));
    else if (date === range.startDate) map.set(date, halfSet(range.startHalf));
    else if (date === range.endDate) map.set(date, halfSet(range.endHalf));
    else map.set(date, halfSet("FULL"));
  }
  return map;
}

/**
 * The first existing request that clashes with the new one. Two requests may share a day only when they take
 * different halves of it (for example a morning half day and an afternoon half day).
 */
export function findOverlap<T extends RangeLike>(candidate: RangeLike, existing: readonly T[]): T | null {
  const mine = occupancy(candidate);
  for (const other of existing) {
    if (other.endDate < candidate.startDate || other.startDate > candidate.endDate) continue;
    for (const [date, halves] of occupancy(other)) {
      const wanted = mine.get(date);
      if (wanted && [...halves].some((h) => wanted.has(h))) return other;
    }
  }
  return null;
}

// ------------------------------------------------------------------ ledger maths

export interface LedgerRow {
  kind: EntryKind;
  days: number;
}

/** The balance is simply the sum of the signed ledger rows. */
export function ledgerBalance(rows: readonly Pick<LedgerRow, "days">[]): number {
  return round1(rows.reduce((sum, r) => sum + r.days, 0));
}

export interface BalanceSummary {
  granted: number;
  carriedForward: number;
  adjusted: number;
  /** Days taken: debits minus reversals, as a positive number. */
  used: number;
  expired: number;
  balance: number;
}

export function summariseLedger(rows: readonly LedgerRow[]): BalanceSummary {
  const sum = (kinds: readonly EntryKind[]) => round1(rows.filter((r) => kinds.includes(r.kind)).reduce((s, r) => s + r.days, 0));
  return {
    granted: sum(["GRANT"]),
    carriedForward: sum(["CARRY_FORWARD"]),
    adjusted: sum(["ADJUSTMENT"]),
    used: round1(-sum(["DEBIT", "REVERSAL"])),
    expired: round1(-sum(["EXPIRE"])),
    balance: ledgerBalance(rows),
  };
}

/** What can still be requested: the balance minus days already promised to requests that wait for approval. */
export function availableDays(balance: number, pending: number): number {
  return round1(balance - pending);
}

// ------------------------------------------------------------------ yearly grant and carry-forward

/**
 * Quota granted for a leave year to someone who joined on `dateOfJoining`.
 *  - joined before the year started (or on 1 January): the full annual quota;
 *  - joined during the year: quota x (days from the joining date to 31 December, joining day included) / days in the
 *    year, rounded to the NEAREST 0.5 (a quarter-way value rounds up);
 *  - joined after the year ended: nothing.
 */
export function proRataQuota(annualQuota: number, dateOfJoining: string, year: number): number {
  const joinYear = yearOf(dateOfJoining);
  if (joinYear > year) return 0;
  if (joinYear < year) return round1(annualQuota);
  const remaining = diffDays(dateOfJoining, `${year}-12-31`) + 1;
  return Math.max(0, roundToHalf((annualQuota * remaining) / daysInYear(year)));
}

/** Days that move into the next year: the unused balance, never more than the type's limit, never negative. */
export function carryForwardDays(previousBalance: number, limit: number): number {
  return Math.max(0, round1(Math.min(previousBalance, limit)));
}

export const grantKey = (employeeId: string, typeId: string, year: number) => `grant:${employeeId}:${typeId}:${year}`;
export const carryKey = (employeeId: string, typeId: string, toYear: number) => `carry:${employeeId}:${typeId}:${toYear}`;
export const debitKey = (requestId: string, year: number) => `debit:${requestId}:${year}`;
export const reversalKey = (requestId: string, year: number) => `reversal:${requestId}:${year}`;

/** Whether a grant for `year` may be created for this employee (not before they joined, not after they left, not too far ahead). */
export function grantYearProblem(input: { year: number; today: string; dateOfJoining: string; dateOfLeaving?: string | null; exited?: boolean }): string | null {
  const thisYear = yearOf(input.today);
  if (!Number.isInteger(input.year) || input.year < 2000 || input.year > thisYear + MAX_YEARS_AHEAD) return `Choose a year between 2000 and ${thisYear + MAX_YEARS_AHEAD}.`;
  if (yearOf(input.dateOfJoining) > input.year) return "This employee joined after that year.";
  if (input.dateOfLeaving && yearOf(input.dateOfLeaving) < input.year) return "This employee had already left before that year.";
  if (input.exited && !input.dateOfLeaving) return "This employee has left.";
  return null;
}

// ------------------------------------------------------------------ validating a request

export interface EmployeeFacts {
  dateOfJoining: string;
  gender: GenderValue | null;
  status: "ACTIVE" | "ON_NOTICE" | "EXITED";
}

export interface YearBalance {
  /** Ledger balance for the year. */
  balance: number;
  /** Days of other requests of the same type that wait for approval in that year. */
  pending: number;
}

export interface EvaluateInput {
  today: string;
  employee: EmployeeFacts;
  type: LeaveTypeRules;
  startDate: string;
  endDate: string;
  startHalf: LeaveHalf;
  endHalf: LeaveHalf;
  reason: string;
  holidays: ReadonlySet<string>;
  existing: readonly RangeLike[];
  /** Balance per leave year (as a string key), for every year the request touches. */
  balances: Record<string, YearBalance>;
  weeklyOffs?: readonly number[];
}

export interface Evaluation {
  ok: boolean;
  /** Plain-English reasons the request cannot be made (empty when ok). */
  errors: string[];
  warnings: string[];
  days: number;
  byYear: Record<string, number>;
  lines: DayLine[];
  startHalf: LeaveHalf;
  endHalf: LeaveHalf;
  /** Balance left after this request per year, counting pending requests too. */
  balanceAfter: Record<string, number>;
}

/** Returns every reason a request cannot be made, plus the live "this will use N days" numbers for the Apply dialog. */
export function evaluateLeaveRequest(input: EvaluateInput): Evaluation {
  const { type, employee } = input;
  const blank: Evaluation = { ok: false, errors: [], warnings: [], days: 0, byYear: {}, lines: [], startHalf: input.startHalf, endHalf: input.endHalf, balanceAfter: {} };
  const fail = (...errors: string[]): Evaluation => ({ ...blank, errors });

  if (employee.status === "EXITED") return fail("Employees who have left the company cannot apply for leave.");
  if (type.isActive === false) return fail(`${type.name} is not available right now.`);
  if (type.applicableGender) {
    if (!employee.gender) return fail(`${type.name} is for ${GENDER_LABELS[type.applicableGender].toLowerCase()} only, and no gender is recorded for you. Ask HR to update your Employee record.`);
    if (employee.gender !== type.applicableGender) return fail(`${type.name} is not available for your employee record.`);
  }
  if (!isIsoDate(input.startDate) || !isIsoDate(input.endDate)) return fail("Choose a valid start and end date.");
  if (input.endDate < input.startDate) return fail("The end date cannot be before the start date.");

  const errors: string[] = [];
  const warnings: string[] = [];

  if (input.startDate < employee.dateOfJoining) errors.push(`You joined on ${formatIsoDate(employee.dateOfJoining)}, so leave cannot start before that day.`);
  const oldest = addDays(input.today, -MAX_BACKDATE_DAYS);
  if (input.startDate < oldest) errors.push(`Leave can only be applied for up to ${MAX_BACKDATE_DAYS} days after it started. For older dates please ask HR.`);
  const lastYear = yearOf(input.today) + MAX_YEARS_AHEAD;
  if (yearOf(input.endDate) > lastYear) errors.push(`Leave can only be applied up to 31 Dec ${lastYear}.`);

  if (!type.allowHalfDay && (input.startHalf !== "FULL" || input.endHalf !== "FULL")) errors.push(`${type.name} does not allow half days. Choose full days.`);

  const counted = countLeaveDays({
    startDate: input.startDate,
    endDate: input.endDate,
    startHalf: input.startHalf,
    endHalf: input.endHalf,
    holidays: input.holidays,
    countOffDays: type.countWeekendsAndHolidays,
    weeklyOffs: input.weeklyOffs,
  });
  if (!counted.ok) return { ...blank, errors: [...errors, counted.error] };

  if (counted.days <= 0) {
    errors.push("These dates are all weekly offs or holidays, so no leave is needed.");
  }

  const earliest = addDays(input.today, type.minNoticeDays);
  if (type.minNoticeDays > 0 && input.startDate < earliest) {
    errors.push(`${type.name} needs at least ${type.minNoticeDays} ${type.minNoticeDays === 1 ? "day" : "days"} of notice. The earliest start date is ${formatIsoDate(earliest)}.`);
  }

  if (type.maxConsecutiveDays !== null && counted.days > type.maxConsecutiveDays) {
    errors.push(`${type.name} can be taken for at most ${formatDays(type.maxConsecutiveDays)} at a time. This request uses ${formatDays(counted.days)}.`);
  }

  const reason = input.reason.trim();
  if (type.requiresReasonAlways && reason.length < 3) errors.push("Please give a reason for your leave.");
  if (reason.length > MAX_REASON_LENGTH) errors.push(`The reason can be at most ${MAX_REASON_LENGTH} characters.`);

  const clash = findOverlap({ startDate: input.startDate, endDate: input.endDate, startHalf: counted.startHalf, endHalf: counted.endHalf }, input.existing);
  if (clash) errors.push(`You already have leave from ${formatDateRange(clash.startDate, clash.endDate)} that overlaps these dates.`);

  const balanceAfter: Record<string, number> = {};
  for (const [year, days] of Object.entries(counted.byYear)) {
    const b = input.balances[year] ?? { balance: 0, pending: 0 };
    const available = availableDays(b.balance, b.pending);
    balanceAfter[year] = round1(available - days);
    if (days > available && !type.allowNegativeBalance) {
      const waiting = b.pending > 0 ? ` (${formatDays(b.pending)} more ${b.pending === 1 ? "is" : "are"} already waiting for approval)` : "";
      errors.push(
        available <= 0
          ? `You have no ${type.name} left for ${year}${waiting}. This request needs ${formatDays(days)}.`
          : `You have only ${formatDays(available)} of ${type.name} left for ${year}${waiting}, and this request needs ${formatDays(days)}.`,
      );
    } else if (days > available && type.allowNegativeBalance) {
      warnings.push(`This will take your ${type.name} balance for ${year} below zero (${formatDays(round1(available - days))}).`);
    }
  }

  if (type.attachmentRequiredAfterDays !== null && counted.days > type.attachmentRequiredAfterDays) {
    warnings.push(`For more than ${formatDays(type.attachmentRequiredAfterDays)} of ${type.name}, HR may ask for a supporting document. Keep it ready; uploading is not available in the portal yet.`);
  }
  const skipped = counted.lines.filter((l) => l.skipped);
  if (skipped.length > 0 && counted.days > 0) {
    warnings.push(`${skipped.length} ${skipped.length === 1 ? "day is" : "days are"} not counted because of weekly offs or holidays.`);
  }

  return { ok: errors.length === 0, errors, warnings, days: counted.days, byYear: counted.byYear, lines: counted.lines, startHalf: counted.startHalf, endHalf: counted.endHalf, balanceAfter };
}

// ------------------------------------------------------------------ cancelling

export type CancelCheck = { ok: true; needsApprovalCancel: boolean; reverses: boolean } | { ok: false; error: string };

/**
 * Who may cancel what:
 *  - a PENDING request: its owner, or HR / Admin (HR / Admin must give a reason);
 *  - an APPROVED request that has not started yet (start date after today): its owner, or HR / Admin;
 *  - an APPROVED request that has already started: HR / Admin only, with a reason;
 *  - REJECTED and CANCELLED requests are final.
 */
export function checkCancel(input: { status: LeaveStatus; startDate: string; today: string; actorIsOwner: boolean; actorRole: "ADMIN" | "HR" | "FINANCE" | "STAFF"; reason: string }): CancelCheck {
  const isHrOrAdmin = input.actorRole === "ADMIN" || input.actorRole === "HR";
  if (!input.actorIsOwner && !isHrOrAdmin) return { ok: false, error: "Only the person who requested this leave, HR or an Admin can cancel it." };
  if (input.status === "REJECTED" || input.status === "CANCELLED") return { ok: false, error: `This leave is already ${input.status.toLowerCase()} and cannot be cancelled.` };
  const reason = input.reason.trim();
  if (!input.actorIsOwner && reason.length < 3) return { ok: false, error: "Please give a reason. The employee will see it." };
  if (reason.length > MAX_REASON_LENGTH) return { ok: false, error: `The reason can be at most ${MAX_REASON_LENGTH} characters.` };
  if (input.status === "PENDING") return { ok: true, needsApprovalCancel: true, reverses: false };
  const started = input.startDate <= input.today;
  if (started && !isHrOrAdmin) return { ok: false, error: "This leave has already started, so only HR or an Admin can cancel it. Please ask them." };
  if (started && reason.length < 3) return { ok: false, error: "Please give a reason for cancelling leave that has already started." };
  return { ok: true, needsApprovalCancel: false, reverses: true };
}

/** Reversal rows for a cancelled request: for each year, what was debited minus what was already returned. */
export function planReversals(entries: ReadonlyArray<{ kind: EntryKind; year: number; days: number }>): Array<{ year: number; days: number }> {
  const net = new Map<number, number>();
  for (const e of entries) {
    if (e.kind === "DEBIT" || e.kind === "REVERSAL") net.set(e.year, round1((net.get(e.year) ?? 0) + e.days));
  }
  return [...net.entries()].filter(([, days]) => days < 0).map(([year, days]) => ({ year, days: round1(-days) })).sort((a, b) => a.year - b.year);
}

// ------------------------------------------------------------------ manual adjustments

export const MAX_ADJUSTMENT_DAYS = 365;

export function checkAdjustment(input: { days: number; reason: string; currentBalance: number; allowNegativeBalance: boolean }): string | null {
  if (!Number.isFinite(input.days) || input.days === 0) return "Enter the number of days to add (positive) or take away (negative).";
  if (Math.abs(input.days) > MAX_ADJUSTMENT_DAYS) return `An adjustment can be at most ${MAX_ADJUSTMENT_DAYS} days.`;
  if (Math.round(input.days * 2) !== input.days * 2) return "Use whole or half days (for example 1, 0.5 or -2).";
  if (input.reason.trim().length < 3) return "Please give a reason. It is saved with the adjustment.";
  if (input.reason.trim().length > MAX_REASON_LENGTH) return `The reason can be at most ${MAX_REASON_LENGTH} characters.`;
  if (input.days < 0 && !input.allowNegativeBalance && round1(input.currentBalance + input.days) < 0) {
    return `That would take the balance below zero (it is ${formatDays(input.currentBalance)} now). Take away at most ${formatDays(Math.max(0, input.currentBalance))}.`;
  }
  return null;
}

// ------------------------------------------------------------------ roles

export function canManageLeave(role: "ADMIN" | "HR" | "FINANCE" | "STAFF"): boolean {
  return role === "ADMIN" || role === "HR";
}

// ------------------------------------------------------------------ month calendar

export interface CalendarCell {
  date: string;
  inMonth: boolean;
  /** 0 = Sunday ... 6 = Saturday */
  weekday: number;
}

/** "YYYY-MM" or null. */
export function parseMonth(value: string | undefined | null): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(value ?? "");
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year >= 2000 && year <= 2100 && month >= 1 && month <= 12 ? { year, month } : null;
}

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function monthRange(year: number, month: number): { first: string; last: string } {
  const first = `${monthKey(year, month)}-01`;
  return { first, last: addDays(`${monthKey(shiftMonth(year, month, 1).year, shiftMonth(year, month, 1).month)}-01`, -1) };
}

/** Weeks (Monday first) covering the month, each with seven cells. */
export function monthGrid(year: number, month: number): CalendarCell[][] {
  const { first, last } = monthRange(year, month);
  const lead = (weekday(first) + 6) % 7;
  const start = addDays(first, -lead);
  const weeks: CalendarCell[][] = [];
  let cursor = start;
  while (cursor <= last) {
    const week: CalendarCell[] = [];
    for (let i = 0; i < 7; i++, cursor = addDays(cursor, 1)) {
      week.push({ date: cursor, inMonth: cursor >= first && cursor <= last, weekday: weekday(cursor) });
    }
    weeks.push(week);
  }
  return weeks;
}

/** Does this request touch `date`, and for how much of the day? 1 = whole day, 0.5 = half. 0 = not on leave. */
export function dayShare(range: RangeLike, date: string): number {
  if (date < range.startDate || date > range.endDate) return 0;
  const halves = occupancy(range).get(date);
  return halves ? halves.size / 2 : 0;
}

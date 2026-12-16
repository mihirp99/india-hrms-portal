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
 * THE ONE PLACE that defines the weekly offs (SolidCAM Leave and Attendance Policy, "Business Hours"):
 *  - working days: Monday to Friday and the ODD Saturdays (the 1st, 3rd and 5th Saturday of the month);
 *  - weekly offs: every Sunday and the EVEN Saturdays (the 2nd and 4th Saturday).
 * "Nth Saturday" is counted by the day of the month: days 1-7 are the 1st Saturday, 8-14 the 2nd, and so on.
 *
 * NOTE: the Company settings module (owner: Vaibhav, key `settings`, "working days") may own this later. Until then
 * this function is what leave, the calendar and (later) attendance all call.
 */
export function isWeeklyOff(iso: string): boolean {
  const day = new Date(`${iso}T00:00:00Z`);
  const dow = day.getUTCDay();
  if (dow === 0) return true;
  if (dow !== 6) return false;
  const nth = Math.floor((day.getUTCDate() - 1) / 7) + 1;
  return nth % 2 === 0;
}

/** Which Saturday of the month a date is (1 to 5), or 0 when it is not a Saturday. */
export function saturdayNumber(iso: string): number {
  const day = new Date(`${iso}T00:00:00Z`);
  return day.getUTCDay() === 6 ? Math.floor((day.getUTCDate() - 1) / 7) + 1 : 0;
}

/**
 * The attendance cycle runs from the 25th of one month to the 24th of the next (policy, "Attendance Cycle").
 * Recorded here for the attendance module; leave does NOT use it (the leave year is the calendar year).
 */
export const ATTENDANCE_CYCLE = { startDay: 25, endDay: 24 } as const;

/** How far in the past a leave may start (sick leave is often applied for afterwards). */
export const MAX_BACKDATE_DAYS = 30;
/** The longest single request, in calendar days. */
export const MAX_RANGE_DAYS = 366;
/** Leave can be requested up to the end of next year (balances are only granted until then). */
export const MAX_YEARS_AHEAD = 1;
export const MAX_REASON_LENGTH = 500;

export type LeaveHalf = "FULL" | "FIRST_HALF" | "SECOND_HALF";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type EntryKind = "GRANT" | "DEBIT" | "REVERSAL" | "ADJUSTMENT" | "CARRY_FORWARD" | "EXPIRE" | "ACCRUAL";
export type AccrualMode = "UPFRONT" | "MONTHLY" | "EVENT";
export type EmploymentTypeValue = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERN";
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
  ACCRUAL: "Monthly accrual",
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

/** "1 day", "0.5 day", "2.5 days", "1.25 days", "0.625 day" (up to three decimals, trailing zeros dropped). */
export function formatDays(days: number): string {
  const n = roundDays(days);
  return `${formatNumber(n)} ${Math.abs(n) > 0 && Math.abs(n) <= 1 ? "day" : "days"}`;
}

/** 12 -> "12", 7.5 -> "7.5", 1.25 -> "1.25", 0.625 -> "0.625". */
export function formatNumber(n: number): string {
  return String(roundDays(n));
}

/** Leave days are kept to three decimals so quarter-day accruals (1.25) and half of them (0.625) add up exactly. */
export function roundDays(n: number): number {
  return Math.round(n * 1000 + (n < 0 ? -1e-6 : 1e-6)) / 1000;
}

export function round1(n: number): number {
  return Math.round(n * 10 + (n < 0 ? -1e-9 : 1e-9)) / 10;
}

export function roundToHalf(n: number): number {
  return Math.round(n * 2 + (n < 0 ? -1e-9 : 1e-9)) / 2;
}

// ------------------------------------------------------------------ types

export interface LeaveTypeRules {
  id?: string;
  name: string;
  code?: string;
  annualQuota: number;
  isPaid?: boolean;
  allowHalfDay: boolean;
  allowNegativeBalance: boolean;
  carryForwardLimit?: number;
  maxConsecutiveDays: number | null;
  minNoticeDays: number;
  requiresReasonAlways: boolean;
  /** Above this many counted days the employee must tick the proof declaration (for example a medical certificate). */
  attachmentRequiredAfterDays: number | null;
  countWeekendsAndHolidays: boolean;
  applicableGender: GenderValue | null;
  isActive?: boolean;
  accrualMode?: AccrualMode;
  accrualPerMonth?: number;
  maxAccumulation?: number | null;
  advanceDaysAllowed?: number;
  allowClubbing?: boolean;
  lifetimeLimitCount?: number | null;
  /** Empty or missing = every employment type. */
  applicableEmploymentTypes?: readonly EmploymentTypeValue[];
  allowBackdated?: boolean;
  requiredFields?: readonly string[];
  entitlementDaysPerEvent?: number | null;
  validWithinDaysOfEvent?: number | null;
  earliestStartDaysBeforeEvent?: number | null;
  proofNote?: string | null;
  blockedDuringNotice?: boolean;
  prerequisiteTypeCode?: string | null;
  proRataFirstYear?: boolean;
}

/** The extra details a leave type can ask for on the Apply form. */
export const REQUIRED_FIELD_KEYS = ["eventDate", "expectedDeliveryDate", "relationship", "proofDeclaration"] as const;
export type RequiredFieldKey = (typeof REQUIRED_FIELD_KEYS)[number];
export const REQUIRED_FIELD_LABELS: Record<RequiredFieldKey, string> = {
  eventDate: "Date of the event",
  expectedDeliveryDate: "Expected delivery date",
  relationship: "Relationship of the person",
  proofDeclaration: "Declaration that you hold the proof",
};

/** Bereavement: only the immediate family named in the policy. */
export const RELATIONSHIPS = {
  FATHER: "Father",
  FATHER_IN_LAW: "Father-in-law",
  MOTHER: "Mother",
  MOTHER_IN_LAW: "Mother-in-law",
  SPOUSE: "Spouse",
  CHILD: "Own child",
} as const;
export type RelationshipKey = keyof typeof RELATIONSHIPS;
export const RELATIONSHIP_KEYS = Object.keys(RELATIONSHIPS) as RelationshipKey[];

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentTypeValue, string> = { FULL_TIME: "Full time", PART_TIME: "Part time", CONTRACT: "Contract", INTERN: "Interns" };

/** Month of joining, monthly accrual: joined on or before this day = the full month's accrual, later = half of it. ASSUMPTION, see docs/LEAVE.md. */
export const ACCRUAL_FULL_MONTH_UNTIL_DAY = 15;

interface FullType {
  accrualMode: AccrualMode;
  accrualPerMonth: number;
  maxAccumulation: number | null;
  advanceDaysAllowed: number;
  allowClubbing: boolean;
  lifetimeLimitCount: number | null;
  applicableEmploymentTypes: readonly EmploymentTypeValue[];
  allowBackdated: boolean;
  requiredFields: readonly string[];
  entitlementDaysPerEvent: number | null;
  validWithinDaysOfEvent: number | null;
  earliestStartDaysBeforeEvent: number | null;
  proofNote: string | null;
  blockedDuringNotice: boolean;
  prerequisiteTypeCode: string | null;
  proRataFirstYear: boolean;
  carryForwardLimit: number;
}

function full(t: LeaveTypeRules): LeaveTypeRules & FullType {
  return {
    ...t,
    accrualMode: t.accrualMode ?? "UPFRONT",
    accrualPerMonth: t.accrualPerMonth ?? 0,
    maxAccumulation: t.maxAccumulation ?? null,
    advanceDaysAllowed: t.advanceDaysAllowed ?? 0,
    allowClubbing: t.allowClubbing ?? true,
    lifetimeLimitCount: t.lifetimeLimitCount ?? null,
    applicableEmploymentTypes: t.applicableEmploymentTypes ?? [],
    allowBackdated: t.allowBackdated ?? true,
    requiredFields: t.requiredFields ?? [],
    entitlementDaysPerEvent: t.entitlementDaysPerEvent ?? null,
    validWithinDaysOfEvent: t.validWithinDaysOfEvent ?? null,
    earliestStartDaysBeforeEvent: t.earliestStartDaysBeforeEvent ?? null,
    proofNote: t.proofNote ?? null,
    blockedDuringNotice: t.blockedDuringNotice ?? false,
    prerequisiteTypeCode: t.prerequisiteTypeCode ?? null,
    proRataFirstYear: t.proRataFirstYear ?? true,
    carryForwardLimit: t.carryForwardLimit ?? 0,
  };
}

/** The rules of a leave type in plain English, one sentence per line. Shown on the Apply dialog and the Leave types screen. */
export function describeTypeRules(input: LeaveTypeRules): string[] {
  const t = full(input);
  const lines: string[] = [];
  if (t.accrualMode === "MONTHLY") {
    lines.push(
      `Earned ${formatDays(t.accrualPerMonth)} at the end of every month${t.annualQuota > 0 ? ` (${formatDays(t.annualQuota)} a year)` : ""}, not all at once. In the month you join you earn the full amount if you joined on or before the ${ACCRUAL_FULL_MONTH_UNTIL_DAY}th, otherwise half.`,
    );
  } else if (t.accrualMode === "EVENT") {
    lines.push(`Not a yearly balance: ${t.entitlementDaysPerEvent !== null ? `${formatDays(t.entitlementDaysPerEvent)} for each event` : "granted for each event"}.`);
  } else if (t.annualQuota > 0) {
    lines.push(`${formatDays(t.annualQuota)} are given on 1 January each year${t.proRataFirstYear ? ", pro-rated if you join during the year" : ", in full even if you join during the year"}.`);
  } else if (t.allowNegativeBalance) {
    lines.push("No balance to run out of: every day taken is recorded.");
  } else {
    lines.push("No yearly quota: HR adds days when they are earned.");
  }
  if (t.accrualMode !== "EVENT") {
    lines.push(t.carryForwardLimit > 0 ? `Up to ${formatDays(t.carryForwardLimit)} of unused days carry into the next year.` : "Unused days lapse at the end of the year.");
    if (t.maxAccumulation !== null) lines.push(`The balance (carried forward plus earned) can never go above ${formatDays(t.maxAccumulation)}.`);
    if (t.advanceDaysAllowed > 0) lines.push(`You can take up to ${formatDays(t.advanceDaysAllowed)} in advance of what you have earned.`);
  }
  if (t.maxConsecutiveDays !== null) lines.push(`At most ${formatDays(t.maxConsecutiveDays)} in a row.`);
  if (!t.allowClubbing) lines.push("Cannot be combined with any other leave: it may not touch another leave, even across a weekend or holiday.");
  else if (t.accrualMode === "EVENT") lines.push("Can be combined with Annual Leave if your reporting manager permits.");
  if (t.lifetimeLimitCount !== null) lines.push(`Can be taken ${t.lifetimeLimitCount === 1 ? "only once" : `at most ${t.lifetimeLimitCount} times`} in your career.`);
  if (t.validWithinDaysOfEvent !== null) lines.push(`Has to start within ${t.validWithinDaysOfEvent} days of the event.`);
  if (t.earliestStartDaysBeforeEvent !== null) lines.push(`Can start at most ${t.earliestStartDaysBeforeEvent / 7} weeks before the expected delivery date.`);
  if (t.prerequisiteTypeCode) lines.push(`Only after your approved ${t.prerequisiteTypeCode} leave has ended.`);
  if (t.requiredFields.length > 0) lines.push(`You will be asked for: ${t.requiredFields.map((f) => (REQUIRED_FIELD_LABELS[f as RequiredFieldKey] ?? f).toLowerCase()).join(", ")}.`);
  if (t.attachmentRequiredAfterDays !== null) lines.push(`For more than ${formatDays(t.attachmentRequiredAfterDays)} you declare that you will give HR ${t.proofNote ?? "a supporting document"}.`);
  else if (t.proofNote) lines.push(`Proof: ${t.proofNote} (HR verifies).`);
  lines.push(t.allowHalfDay ? "Half days are allowed." : "Full days only.");
  lines.push(t.countWeekendsAndHolidays ? "Weekly offs and holidays inside the leave are counted." : "Weekly offs and holidays inside the leave are not counted.");
  lines.push(t.allowBackdated ? `Can be applied for up to ${MAX_BACKDATE_DAYS} days after it started.` : "Has to be applied for on or before its first day.");
  if (t.minNoticeDays > 0) lines.push(`Needs ${t.minNoticeDays} ${t.minNoticeDays === 1 ? "day" : "days"} of notice.`);
  if (t.blockedDuringNotice) lines.push("Not available while you are serving your notice period, unless HR and your manager make an exception.");
  if (t.applicableGender) lines.push(`For ${GENDER_LABELS[t.applicableGender].toLowerCase()} only.`);
  if (t.applicableEmploymentTypes.length > 0) lines.push(`For: ${t.applicableEmploymentTypes.map((e) => EMPLOYMENT_TYPE_LABELS[e].toLowerCase()).join(", ")} only.`);
  if (!(t.isPaid ?? true)) lines.push("Unpaid leave: it reduces pay for those days.");
  return lines;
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
  /** Overrides the weekly-off rule (default: isWeeklyOff). */
  isOff?: (iso: string) => boolean;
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

  const isOff = input.isOff ?? isWeeklyOff;
  const lines: DayLine[] = [];
  const byYear: Record<string, number> = {};
  let total = 0;
  for (const date of eachDate(startDate, endDate)) {
    let skipped: DayLine["skipped"];
    if (!input.countOffDays) {
      if (input.holidays.has(date)) skipped = "holiday";
      else if (isOff(date)) skipped = "weekly-off";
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
      byYear[key] = roundDays((byYear[key] ?? 0) + value);
      total += value;
    }
  }
  return { ok: true, days: roundDays(total), byYear, lines, startHalf: halves.startHalf, endHalf: halves.endHalf };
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
  return roundDays(rows.reduce((sum, r) => sum + r.days, 0));
}

export interface BalanceSummary {
  granted: number;
  /** Monthly accruals. */
  accrued: number;
  carriedForward: number;
  adjusted: number;
  /** Days taken: debits minus reversals, as a positive number. */
  used: number;
  expired: number;
  balance: number;
}

export function summariseLedger(rows: readonly LedgerRow[]): BalanceSummary {
  const sum = (kinds: readonly EntryKind[]) => roundDays(rows.filter((r) => kinds.includes(r.kind)).reduce((s, r) => s + r.days, 0));
  return {
    granted: sum(["GRANT"]),
    accrued: sum(["ACCRUAL"]),
    carriedForward: sum(["CARRY_FORWARD"]),
    adjusted: sum(["ADJUSTMENT"]),
    used: roundDays(-sum(["DEBIT", "REVERSAL"])),
    expired: roundDays(-sum(["EXPIRE"])),
    balance: ledgerBalance(rows),
  };
}

/** What can still be requested: the balance minus days already promised to requests that wait for approval. */
export function availableDays(balance: number, pending: number): number {
  return roundDays(balance - pending);
}

// ------------------------------------------------------------------ yearly grant and carry-forward

/**
 * Quota granted for a leave year to someone who joined on `dateOfJoining`.
 *  - joined before the year started (or on 1 January): the full annual quota;
 *  - joined during the year: quota x (days from the joining date to 31 December, joining day included) / days in the
 *    year, rounded to the NEAREST 0.5 (a quarter-way value rounds up);
 *  - joined after the year ended: nothing.
 */
export function proRataQuota(annualQuota: number, dateOfJoining: string, year: number, proRata = true): number {
  const joinYear = yearOf(dateOfJoining);
  if (joinYear > year) return 0;
  if (joinYear < year || !proRata) return roundDays(annualQuota);
  const remaining = diffDays(dateOfJoining, `${year}-12-31`) + 1;
  return Math.max(0, roundToHalf((annualQuota * remaining) / daysInYear(year)));
}

/**
 * Days that move into the next year: the unused balance, never more than the type's limit, never negative, and (when
 * the type has a maximum accumulation) never so many that carry-forward plus what the new year already holds goes above it.
 */
export function carryForwardDays(previousBalance: number, limit: number, maxAccumulation: number | null = null, newYearBalance = 0): number {
  const room = maxAccumulation === null ? Number.POSITIVE_INFINITY : maxAccumulation - newYearBalance;
  return Math.max(0, roundDays(Math.min(previousBalance, limit, room)));
}

// ------------------------------------------------------------------ monthly accrual

export const accrualKey = (employeeId: string, typeId: string, year: number, month: number) => `accrual:${employeeId}:${typeId}:${monthKey(year, month)}`;

export function lastDayOfMonth(year: number, month: number): string {
  return monthRange(year, month).last;
}

/**
 * What one month adds for an employee, posted at the month end:
 *  - before the month of joining: nothing; after it: the full monthly amount;
 *  - the month of joining: the full amount when the employee joined on or before the 15th, otherwise half
 *    (ASSUMPTION: the policy only says "pro-rated from the date of joining");
 *  - nothing for a month whose last day is after the employee's last working day.
 */
export function accrualForMonth(input: { perMonth: number; dateOfJoining: string; dateOfLeaving?: string | null; year: number; month: number }): number {
  const last = lastDayOfMonth(input.year, input.month);
  const first = `${monthKey(input.year, input.month)}-01`;
  if (input.dateOfJoining > last) return 0;
  if (input.dateOfLeaving && input.dateOfLeaving < last) return 0;
  if (input.dateOfJoining >= first) {
    return Number.parseInt(input.dateOfJoining.slice(8, 10), 10) <= ACCRUAL_FULL_MONTH_UNTIL_DAY ? roundDays(input.perMonth) : roundDays(input.perMonth / 2);
  }
  return roundDays(input.perMonth);
}

/** Months from (fromYear, fromMonth) up to the last COMPLETE month: a month is complete once its last day has come. */
export function completedMonths(today: string, from: { year: number; month: number }): Array<{ year: number; month: number }> {
  const out: Array<{ year: number; month: number }> = [];
  let cursor = from;
  while (lastDayOfMonth(cursor.year, cursor.month) <= today && out.length < 48) {
    out.push(cursor);
    cursor = shiftMonth(cursor.year, cursor.month, 1);
  }
  return out;
}

export interface PlannedAccrual {
  year: number;
  month: number;
  days: number;
  /** The month's amount was cut (or zeroed) by the maximum accumulation. */
  capped: boolean;
  full: number;
}

/**
 * Which accrual rows still have to be written, oldest month first. `balanceByYear` is each year's balance before this
 * plan; the running balance respects `maxAccumulation` (carry-forward plus accrual together never exceed it).
 * `posted` holds the "yyyy-mm" months that already have a row (idempotency).
 */
export function planAccruals(input: {
  perMonth: number;
  maxAccumulation: number | null;
  dateOfJoining: string;
  dateOfLeaving?: string | null;
  months: ReadonlyArray<{ year: number; month: number }>;
  balanceByYear: Readonly<Record<number, number>>;
  posted: ReadonlySet<string>;
}): PlannedAccrual[] {
  const running: Record<number, number> = { ...input.balanceByYear };
  const plan: PlannedAccrual[] = [];
  for (const m of input.months) {
    if (input.posted.has(monthKey(m.year, m.month))) continue;
    const amount = accrualForMonth({ perMonth: input.perMonth, dateOfJoining: input.dateOfJoining, dateOfLeaving: input.dateOfLeaving, year: m.year, month: m.month });
    if (amount <= 0) continue;
    const balance = running[m.year] ?? 0;
    const room = input.maxAccumulation === null ? amount : Math.max(0, roundDays(input.maxAccumulation - balance));
    const days = Math.min(amount, room);
    running[m.year] = roundDays(balance + days);
    plan.push({ year: m.year, month: m.month, days: roundDays(days), capped: days < amount, full: amount });
  }
  return plan;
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

// ------------------------------------------------------------------ clubbing

/**
 * Two leaves are "next to each other" (clubbed) when they share a day, or when nothing but weekly offs and holidays
 * lies between them. So AL on Friday and CL on the following Monday ARE adjacent (the weekend between is off), but
 * AL on Monday and CL on Wednesday are NOT (Tuesday is a working day). A half day counts like a whole day: CL in the
 * morning and AL in the afternoon of the same day share that day.
 */
export function isAdjacentLeave(candidate: { startDate: string; endDate: string }, other: { startDate: string; endDate: string }, isOff: (iso: string) => boolean): boolean {
  if (other.endDate >= candidate.startDate && other.startDate <= candidate.endDate) return true;
  const covers = (d: string) => d >= other.startDate && d <= other.endDate;
  if (other.endDate < candidate.startDate) {
    for (let d = addDays(candidate.startDate, -1), i = 0; i < 90; d = addDays(d, -1), i++) {
      if (covers(d)) return true;
      if (!isOff(d)) return false;
    }
    return false;
  }
  for (let d = addDays(candidate.endDate, 1), i = 0; i < 90; d = addDays(d, 1), i++) {
    if (covers(d)) return true;
    if (!isOff(d)) return false;
  }
  return false;
}

/** What the evaluation needs to know about one existing request of the employee (pending or approved). */
export interface RequestFact extends ExistingLeave {
  leaveTypeId: string;
  typeCode: string;
  typeName: string;
  allowClubbing: boolean;
  days: number;
  status: "PENDING" | "APPROVED";
  eventKey: string | null;
}

/** Splits the employee's pending and approved requests into what evaluateLeaveRequest wants for ONE leave type. */
export function deriveEvaluationContext(type: { id?: string; prerequisiteTypeCode?: string | null }, facts: readonly RequestFact[]): { existing: ExistingLeave[]; history: EventHistoryItem[]; prerequisite: PrerequisiteInfo | null } {
  const existing: ExistingLeave[] = facts.map((f) => ({ startDate: f.startDate, endDate: f.endDate, startHalf: f.startHalf, endHalf: f.endHalf, leaveTypeId: f.leaveTypeId, typeName: f.typeName, allowClubbing: f.allowClubbing, days: f.days }));
  const history: EventHistoryItem[] = facts.filter((f) => type.id !== undefined && f.leaveTypeId === type.id).map((f) => ({ eventKey: f.eventKey, days: f.days }));
  const wanted = type.prerequisiteTypeCode ?? null;
  const matching = wanted ? facts.filter((f) => f.typeCode === wanted && f.status === "APPROVED") : [];
  const prerequisite = wanted ? { typeName: matching[0]?.typeName ?? wanted, approved: matching.map((f) => ({ eventKey: f.eventKey, endDate: f.endDate })) } : null;
  return { existing, history, prerequisite };
}

// ------------------------------------------------------------------ validating a request

export interface EmployeeFacts {
  dateOfJoining: string;
  gender: GenderValue | null;
  status: "ACTIVE" | "ON_NOTICE" | "EXITED";
  /** Missing is treated as FULL_TIME. */
  employmentType?: EmploymentTypeValue;
}

export interface YearBalance {
  /** Ledger balance for the year. */
  balance: number;
  /** Days of other requests of the same type that wait for approval in that year. */
  pending: number;
}

/** A leave the employee already has (pending or approved) near the requested dates. */
export interface ExistingLeave extends RangeLike {
  leaveTypeId?: string;
  typeName?: string;
  allowClubbing?: boolean;
  days?: number;
}

/** An earlier request of the SAME leave type (pending or approved), used for per-event entitlements and lifetime limits. */
export interface EventHistoryItem {
  /** The event it belongs to: the expected delivery date, else the event date, else null (each such request is its own event). */
  eventKey: string | null;
  days: number;
}

export interface PrerequisiteInfo {
  typeName: string;
  approved: ReadonlyArray<{ eventKey: string | null; endDate: string }>;
}

export interface EventDetails {
  eventDate?: string | null;
  expectedDeliveryDate?: string | null;
  relationship?: string | null;
  proofDeclared?: boolean;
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
  existing: readonly ExistingLeave[];
  /** Balance per leave year (as a string key), for every year the request touches. */
  balances: Record<string, YearBalance>;
  /** Overrides the weekly-off rule (default: isWeeklyOff). */
  isOff?: (iso: string) => boolean;
  details?: EventDetails;
  history?: readonly EventHistoryItem[];
  prerequisite?: PrerequisiteInfo | null;
  /** HR / Admin exception with a mandatory reason: waives the rules marked overridable (see `overridable` below). */
  override?: { reason: string } | null;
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
  /** The rules an HR / Admin exception waived for this request. */
  waived: string[];
  /** The event this request belongs to (expected delivery date, else event date), or null. */
  eventKey: string | null;
}

interface Problem {
  message: string;
  overridable: boolean;
}

export const MIN_OVERRIDE_REASON = 5;

/** Returns every reason a request cannot be made, plus the live "this will use N days" numbers for the Apply dialog. */
export function evaluateLeaveRequest(input: EvaluateInput): Evaluation {
  const { employee } = input;
  const type = full(input.type);
  const isOffDay = (iso: string) => (input.isOff ?? isWeeklyOff)(iso) || input.holidays.has(iso);
  const blank: Evaluation = { ok: false, errors: [], warnings: [], days: 0, byYear: {}, lines: [], startHalf: input.startHalf, endHalf: input.endHalf, balanceAfter: {}, waived: [], eventKey: null };
  const fail = (...errors: string[]): Evaluation => ({ ...blank, errors });

  if (employee.status === "EXITED") return fail("Employees who have left the company cannot apply for leave.");
  if (type.isActive === false) return fail(`${type.name} is not available right now.`);
  if (type.applicableGender) {
    if (!employee.gender) return fail(`${type.name} is for ${GENDER_LABELS[type.applicableGender].toLowerCase()} only, and no gender is recorded for you. Ask HR to update your Employee record.`);
    if (employee.gender !== type.applicableGender) return fail(`${type.name} is not available for your employee record.`);
  }
  if (type.applicableEmploymentTypes.length > 0 && !type.applicableEmploymentTypes.includes(employee.employmentType ?? "FULL_TIME")) {
    return fail(`${type.name} is not available for your employment type (${EMPLOYMENT_TYPE_LABELS[employee.employmentType ?? "FULL_TIME"].toLowerCase()}).`);
  }
  if (!isIsoDate(input.startDate) || !isIsoDate(input.endDate)) return fail("Choose a valid start and end date.");
  if (input.endDate < input.startDate) return fail("The end date cannot be before the start date.");

  const problems: Problem[] = [];
  const warnings: string[] = [];
  const hard = (message: string) => problems.push({ message, overridable: false });
  const soft = (message: string) => problems.push({ message, overridable: true });
  const details = input.details ?? {};

  if (input.startDate < employee.dateOfJoining) hard(`You joined on ${formatIsoDate(employee.dateOfJoining)}, so leave cannot start before that day.`);
  if (!type.allowBackdated) {
    if (input.startDate < input.today) soft(`${type.name} has to be applied for on or before its first day. Choose today or a later start date, or ask HR for an exception.`);
  } else {
    const oldest = addDays(input.today, -MAX_BACKDATE_DAYS);
    if (input.startDate < oldest) soft(`Leave can only be applied for up to ${MAX_BACKDATE_DAYS} days after it started. For older dates please ask HR.`);
  }
  const lastYear = yearOf(input.today) + MAX_YEARS_AHEAD;
  if (yearOf(input.endDate) > lastYear) hard(`Leave can only be applied up to 31 Dec ${lastYear}.`);

  if (!type.allowHalfDay && (input.startHalf !== "FULL" || input.endHalf !== "FULL")) hard(`${type.name} does not allow half days. Choose full days.`);

  const counted = countLeaveDays({
    startDate: input.startDate,
    endDate: input.endDate,
    startHalf: input.startHalf,
    endHalf: input.endHalf,
    holidays: input.holidays,
    countOffDays: type.countWeekendsAndHolidays,
    isOff: input.isOff,
  });
  if (!counted.ok) return { ...blank, errors: [...problems.map((p) => p.message), counted.error] };

  if (counted.days <= 0) hard("These dates are all weekly offs or holidays, so no leave is needed.");

  const earliest = addDays(input.today, type.minNoticeDays);
  if (type.minNoticeDays > 0 && input.startDate < earliest) {
    soft(`${type.name} needs at least ${type.minNoticeDays} ${type.minNoticeDays === 1 ? "day" : "days"} of notice. The earliest start date is ${formatIsoDate(earliest)}.`);
  }

  const sameType = (o: ExistingLeave) => type.id !== undefined && o.leaveTypeId === type.id;
  if (type.maxConsecutiveDays !== null) {
    const group = [{ startDate: input.startDate, endDate: input.endDate }];
    const joined = new Set<ExistingLeave>();
    for (let grew = true; grew; ) {
      grew = false;
      for (const o of input.existing) {
        if (!joined.has(o) && sameType(o) && group.some((g) => isAdjacentLeave(g, o, isOffDay))) {
          joined.add(o);
          group.push(o);
          grew = true;
        }
      }
    }
    const neighbours = roundDays([...joined].reduce((sum, o) => sum + (o.days ?? 0), 0));
    const total = roundDays(counted.days + neighbours);
    if (total > type.maxConsecutiveDays) {
      soft(
        neighbours > 0
          ? `${type.name} can be taken for at most ${formatDays(type.maxConsecutiveDays)} in a row. With the ${formatDays(neighbours)} you already have right next to these dates, this makes ${formatDays(total)}.`
          : `${type.name} can be taken for at most ${formatDays(type.maxConsecutiveDays)} at a time. This request uses ${formatDays(counted.days)}.`,
      );
    }
  }

  const reason = input.reason.trim();
  if (type.requiresReasonAlways && reason.length < 3) hard("Please give a reason for your leave.");
  if (reason.length > MAX_REASON_LENGTH) hard(`The reason can be at most ${MAX_REASON_LENGTH} characters.`);

  const clash = findOverlap({ startDate: input.startDate, endDate: input.endDate, startHalf: counted.startHalf, endHalf: counted.endHalf }, input.existing);
  if (clash) hard(`You already have leave from ${formatDateRange(clash.startDate, clash.endDate)} that overlaps these dates.`);

  const clubbedWith = input.existing.find((o) => !sameType(o) && (!type.allowClubbing || o.allowClubbing === false) && isAdjacentLeave({ startDate: input.startDate, endDate: input.endDate }, o, isOffDay));
  if (clubbedWith && !clash) {
    const other = clubbedWith.typeName ?? "another leave";
    const blocker = type.allowClubbing ? other : type.name;
    soft(`${blocker} cannot be clubbed with any other leave. You have ${other} from ${formatDateRange(clubbedWith.startDate, clubbedWith.endDate)} right next to these dates (weekly offs and holidays in between do not separate them).`);
  }

  if (type.blockedDuringNotice && employee.status === "ON_NOTICE") {
    soft(`${type.name} cannot be taken while you are serving your notice period. Your reporting manager and HR can approve an exception: ask HR to apply on your behalf.`);
  }

  // ---- event details
  const eventDate = details.eventDate && isIsoDate(details.eventDate) ? details.eventDate : null;
  const expected = details.expectedDeliveryDate && isIsoDate(details.expectedDeliveryDate) ? details.expectedDeliveryDate : null;
  const eventKey = expected ?? eventDate;
  for (const field of type.requiredFields) {
    if (field === "eventDate" && !eventDate) hard(`Enter the date of the event for ${type.name}.`);
    if (field === "expectedDeliveryDate" && !expected) hard("Enter the expected delivery date.");
    if (field === "relationship" && !(details.relationship && details.relationship in RELATIONSHIPS)) hard("Choose the relationship of the person (father, father-in-law, mother, mother-in-law, spouse or own child).");
  }
  const proofLabel = type.proofNote ?? "the supporting document";
  const proofByThreshold = type.attachmentRequiredAfterDays !== null && counted.days > type.attachmentRequiredAfterDays;
  if ((type.requiredFields.includes("proofDeclaration") || proofByThreshold) && !details.proofDeclared) {
    hard(
      proofByThreshold && !type.requiredFields.includes("proofDeclaration")
        ? `For more than ${formatDays(type.attachmentRequiredAfterDays ?? 0)} of ${type.name}, tick the declaration that you will give HR ${proofLabel}.`
        : `Tick the declaration that you hold ${proofLabel}. HR will verify it.`,
    );
  }
  if (eventDate) {
    if (input.startDate < eventDate) soft(`${type.name} cannot start before the event date (${formatIsoDate(eventDate)}).`);
    else if (type.validWithinDaysOfEvent !== null && input.startDate > addDays(eventDate, type.validWithinDaysOfEvent)) {
      soft(`${type.name} has to start within ${type.validWithinDaysOfEvent} days of the event (${formatIsoDate(eventDate)}), so the latest start date is ${formatIsoDate(addDays(eventDate, type.validWithinDaysOfEvent))}.`);
    }
  }
  if (expected && type.earliestStartDaysBeforeEvent !== null) {
    const earliestStart = addDays(expected, -type.earliestStartDaysBeforeEvent);
    if (input.startDate < earliestStart) {
      soft(`${type.name} can start at most ${type.earliestStartDaysBeforeEvent / 7} weeks (${type.earliestStartDaysBeforeEvent} days) before the expected delivery date, so the earliest start is ${formatIsoDate(earliestStart)}.`);
    }
  }

  // ---- event entitlement, lifetime limit, prerequisite
  const history = input.history ?? [];
  if (type.accrualMode === "EVENT" && type.entitlementDaysPerEvent !== null) {
    const usedForEvent = eventKey ? roundDays(history.filter((h) => h.eventKey === eventKey).reduce((sum, h) => sum + h.days, 0)) : 0;
    if (usedForEvent + counted.days > type.entitlementDaysPerEvent) {
      hard(
        usedForEvent > 0
          ? `${type.name} gives ${formatDays(type.entitlementDaysPerEvent)} for each event. You have already requested ${formatDays(usedForEvent)} for this one, so this request of ${formatDays(counted.days)} is too much.`
          : `${type.name} gives ${formatDays(type.entitlementDaysPerEvent)} for each event. This request uses ${formatDays(counted.days)}.`,
      );
    }
  }
  if (type.lifetimeLimitCount !== null) {
    const events = new Set<string>();
    let anonymous = 0;
    for (const h of history) {
      if (h.eventKey) events.add(h.eventKey);
      else anonymous++;
    }
    const alreadyCounted = eventKey !== null && events.has(eventKey);
    if (!alreadyCounted && events.size + anonymous >= type.lifetimeLimitCount) {
      soft(`${type.name} can be taken only ${type.lifetimeLimitCount === 1 ? "once" : `${type.lifetimeLimitCount} times`} in an employee's career, and you have already ${events.size + anonymous === 1 ? "used it once" : `used it ${events.size + anonymous} times`}.`);
    }
  }
  if (type.prerequisiteTypeCode) {
    const name = input.prerequisite?.typeName ?? type.prerequisiteTypeCode;
    const ok = (input.prerequisite?.approved ?? []).some((a) => (eventKey === null || a.eventKey === null || a.eventKey === eventKey) && a.endDate < input.startDate);
    if (!ok) hard(`${type.name} can only be taken after your approved ${name} has ended${eventKey ? " (for the same expected delivery date)" : ""}. There is no such approved leave yet.`);
  }

  // ---- balance (not for event leave)
  const balanceAfter: Record<string, number> = {};
  if (type.accrualMode !== "EVENT") {
    const floor = type.allowNegativeBalance ? Number.NEGATIVE_INFINITY : -type.advanceDaysAllowed;
    for (const [year, days] of Object.entries(counted.byYear)) {
      const b = input.balances[year] ?? { balance: 0, pending: 0 };
      const available = availableDays(b.balance, b.pending);
      const after = roundDays(available - days);
      balanceAfter[year] = after;
      const waiting = b.pending > 0 ? ` (${formatDays(b.pending)} more ${b.pending === 1 ? "is" : "are"} already waiting for approval)` : "";
      if (after < floor - 1e-9) {
        if (type.advanceDaysAllowed > 0) {
          hard(`${type.name}: you have ${formatDays(Math.max(0, available))} for ${year}${waiting}. You may take up to ${formatDays(type.advanceDaysAllowed)} in advance of what you have accrued, and this request needs ${formatDays(days)}, which is more than that.`);
        } else {
          hard(
            available <= 0
              ? `You have no ${type.name} left for ${year}${waiting}. This request needs ${formatDays(days)}.`
              : `You have only ${formatDays(available)} of ${type.name} left for ${year}${waiting}, and this request needs ${formatDays(days)}.`,
          );
        }
      } else if (after < 0) {
        warnings.push(
          type.advanceDaysAllowed > 0
            ? `This takes your ${type.name} balance for ${year} to ${formatDays(after)}: advance leave (up to ${formatDays(type.advanceDaysAllowed)}), covered by the days you accrue next. Your reporting manager has to approve it.`
            : `This will take your ${type.name} balance for ${year} below zero (${formatDays(after)}).`,
        );
      }
    }
  } else {
    for (const [year, days] of Object.entries(counted.byYear)) balanceAfter[year] = roundDays(-days);
  }

  const skipped = counted.lines.filter((l) => l.skipped);
  if (skipped.length > 0 && counted.days > 0) {
    warnings.push(`${skipped.length} ${skipped.length === 1 ? "day is" : "days are"} not counted because of weekly offs or holidays.`);
  }
  if (type.countWeekendsAndHolidays && counted.days > 0) warnings.push("Weekly offs and holidays inside this leave are counted.");

  const waived: string[] = [];
  const errors: string[] = [];
  const override = input.override ?? null;
  const overrideOk = override !== null && override.reason.trim().length >= MIN_OVERRIDE_REASON;
  if (override !== null && !overrideOk) errors.push(`Give the reason for the exception (at least ${MIN_OVERRIDE_REASON} characters).`);
  for (const p of problems) {
    if (p.overridable && overrideOk) {
      waived.push(p.message);
      warnings.push(`Exception applied: ${p.message}`);
    } else errors.push(p.message);
  }

  return { ok: errors.length === 0, errors, warnings, days: counted.days, byYear: counted.byYear, lines: counted.lines, startHalf: counted.startHalf, endHalf: counted.endHalf, balanceAfter, waived, eventKey };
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
    if (e.kind === "DEBIT" || e.kind === "REVERSAL") net.set(e.year, roundDays((net.get(e.year) ?? 0) + e.days));
  }
  return [...net.entries()].filter(([, days]) => days < 0).map(([year, days]) => ({ year, days: roundDays(-days) })).sort((a, b) => a.year - b.year);
}

// ------------------------------------------------------------------ manual adjustments

export const MAX_ADJUSTMENT_DAYS = 365;

export function checkAdjustment(input: { days: number; reason: string; currentBalance: number; allowNegativeBalance: boolean }): string | null {
  if (!Number.isFinite(input.days) || input.days === 0) return "Enter the number of days to add (positive) or take away (negative).";
  if (Math.abs(input.days) > MAX_ADJUSTMENT_DAYS) return `An adjustment can be at most ${MAX_ADJUSTMENT_DAYS} days.`;
  if (Math.round(input.days * 2) !== input.days * 2) return "Use whole or half days (for example 1, 0.5 or -2).";
  if (input.reason.trim().length < 3) return "Please give a reason. It is saved with the adjustment.";
  if (input.reason.trim().length > MAX_REASON_LENGTH) return `The reason can be at most ${MAX_REASON_LENGTH} characters.`;
  if (input.days < 0 && !input.allowNegativeBalance && roundDays(input.currentBalance + input.days) < 0) {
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

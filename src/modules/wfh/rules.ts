/**
 * Business rules for work-from-home requests. PURE functions: no database, no `server-only`, so `npm test` covers them
 * and the request dialog can run the same checks live. The server runs them again on submit.
 *
 * Dates are calendar days "YYYY-MM-DD". Weekly offs come from leave `isWeeklyOff` (Sundays and the 2nd and 4th Saturdays).
 * Company holidays that are not optional are passed in by the caller.
 */

import {
  addDays,
  dbDateToIso,
  diffDays,
  formatDateRange,
  formatIsoDate,
  isIsoDate,
  isWeeklyOff,
  isoToDbDate,
  istToday,
  yearOf,
} from "@/modules/leave/rules";

export { addDays, dbDateToIso, formatDateRange, formatIsoDate, isIsoDate, isWeeklyOff, isoToDbDate, istToday, yearOf };

export const MAX_RANGE_DAYS = 31;
export const MAX_REASON_LENGTH = 500;
export const MIN_REASON_LENGTH = 3;

export type WfhStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export const WFH_STATUS_LABELS: Record<WfhStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export type EmployeeStatus = "ACTIVE" | "ON_NOTICE" | "EXITED";

export interface WfhEmployeeFacts {
  dateOfJoining: string;
  dateOfLeaving: string | null;
  status: EmployeeStatus;
}

export interface BusyRange {
  startDate: string;
  endDate: string;
  status: "PENDING" | "APPROVED";
  /** What the other booking is, for the error message. */
  label: string;
}

export type WfhEvaluation = { ok: true; days: number; workingDates: string[] } | { ok: false; errors: string[] };

export function canManageWfh(role: "ADMIN" | "HR" | "FINANCE" | "STAFF"): boolean {
  return role === "ADMIN" || role === "HR";
}

export function formatWfhDays(days: number): string {
  return days === 1 ? "1 working day" : `${days} working days`;
}

function eachDate(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = start; d <= end && out.length <= MAX_RANGE_DAYS + 1; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Working days in the inclusive range: not a weekly off and not a company holiday. */
export function workingDatesInRange(start: string, end: string, holidays: ReadonlySet<string>): string[] {
  return eachDate(start, end).filter((date) => !isWeeklyOff(date) && !holidays.has(date));
}

function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function evaluateWfhRequest(input: {
  today: string;
  employee: WfhEmployeeFacts;
  startDate: string;
  endDate: string;
  reason: string;
  holidays: ReadonlySet<string>;
  existing: ReadonlyArray<BusyRange>;
}): WfhEvaluation {
  const errors: string[] = [];
  if (!isIsoDate(input.startDate) || !isIsoDate(input.endDate)) return { ok: false, errors: ["Choose a valid start date and end date."] };
  if (input.endDate < input.startDate) errors.push("The end date cannot be before the start date.");
  if (diffDays(input.startDate, input.endDate) + 1 > MAX_RANGE_DAYS) {
    errors.push(`One request can cover at most ${MAX_RANGE_DAYS} calendar days. Split a longer stretch into more than one request.`);
  }
  if (input.employee.status === "EXITED") errors.push("Employees who have left cannot request work from home.");
  if (input.startDate < input.today) errors.push("Work from home can be requested for today or a future date, not for a day that has already passed.");
  const lastAllowed = `${yearOf(input.today) + 1}-12-31`;
  if (input.endDate > lastAllowed) errors.push(`Work from home can be requested up to 31 Dec ${yearOf(input.today) + 1}.`);
  if (input.startDate < input.employee.dateOfJoining) errors.push("The start date is before the joining date.");
  if (input.employee.dateOfLeaving && input.endDate > input.employee.dateOfLeaving) {
    errors.push("The request goes past the last working day.");
  }

  const reason = input.reason.trim();
  if (reason.length < MIN_REASON_LENGTH) errors.push("Please give a short reason.");
  if (reason.length > MAX_REASON_LENGTH) errors.push(`The reason can be at most ${MAX_REASON_LENGTH} characters.`);

  const workingDates = input.endDate >= input.startDate ? workingDatesInRange(input.startDate, input.endDate, input.holidays) : [];
  if (input.endDate >= input.startDate && workingDates.length === 0) {
    errors.push("Those dates are only weekly offs or company holidays. Choose at least one working day.");
  }

  for (const busy of input.existing) {
    if (busy.status !== "PENDING" && busy.status !== "APPROVED") continue;
    if (!rangesOverlap(input.startDate, input.endDate, busy.startDate, busy.endDate)) continue;
    const clash = workingDates.some((date) => date >= busy.startDate && date <= busy.endDate);
    if (clash) {
      errors.push(`This overlaps ${busy.label} (${formatDateRange(busy.startDate, busy.endDate)}, ${busy.status.toLowerCase()}).`);
      break;
    }
  }

  if (errors.length) return { ok: false, errors };
  return { ok: true, days: workingDates.length, workingDates };
}

export type CancelCheck = { ok: true; needsApprovalCancel: boolean } | { ok: false; error: string };

/**
 * Who may cancel:
 *  - PENDING: the owner, or HR / Admin (HR / Admin must give a reason);
 *  - APPROVED and not yet started: the owner, or HR / Admin;
 *  - APPROVED and already started: HR / Admin only, with a reason;
 *  - REJECTED and CANCELLED are final.
 */
export function checkCancel(input: {
  status: WfhStatus;
  startDate: string;
  today: string;
  actorIsOwner: boolean;
  actorRole: "ADMIN" | "HR" | "FINANCE" | "STAFF";
  reason: string;
}): CancelCheck {
  const isHrOrAdmin = canManageWfh(input.actorRole);
  if (!input.actorIsOwner && !isHrOrAdmin) return { ok: false, error: "Only the person who requested this, HR or an Admin can cancel it." };
  if (input.status === "REJECTED" || input.status === "CANCELLED") {
    return { ok: false, error: `This work-from-home request is already ${input.status.toLowerCase()} and cannot be cancelled.` };
  }
  const reason = input.reason.trim();
  if (!input.actorIsOwner && reason.length < MIN_REASON_LENGTH) return { ok: false, error: "Please give a reason. The employee will see it." };
  if (reason.length > MAX_REASON_LENGTH) return { ok: false, error: `The reason can be at most ${MAX_REASON_LENGTH} characters.` };
  if (input.status === "PENDING") return { ok: true, needsApprovalCancel: true };
  const started = input.startDate <= input.today;
  if (started && !isHrOrAdmin) return { ok: false, error: "This work from home has already started, so only HR or an Admin can cancel it. Please ask them." };
  if (started && reason.length < MIN_REASON_LENGTH) return { ok: false, error: "Please give a reason for cancelling work from home that has already started." };
  return { ok: true, needsApprovalCancel: false };
}

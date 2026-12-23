import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { POLICY_LEAVE_TYPES } from "./policy";
import { LEAVE_PAGE_SIZE, hasLeaveFilters, leaveListHref, parseLeaveFilters } from "./filters";
import {
  MAX_BACKDATE_DAYS,
  isWeeklyOff,
  addDays,
  availableDays,
  carryForwardDays,
  carryKey,
  checkAdjustment,
  checkCancel,
  countLeaveDays,
  dayShare,
  debitKey,
  diffDays,
  evaluateLeaveRequest,
  findOverlap,
  formatDateRange,
  formatDays,
  grantKey,
  grantYearProblem,
  isIsoDate,
  istToday,
  ledgerBalance,
  monthGrid,
  normaliseHalves,
  parseMonth,
  planReversals,
  proRataQuota,
  reversalKey,
  roundToHalf,
  shiftMonth,
  summariseLedger,
  type EvaluateInput,
  type LeaveTypeRules,
} from "./rules";
import { adjustSchema, applySchema, leaveTypeSchema } from "./schema";

// 2026-12-16 is a Wednesday. 2026-12-25 (Fri) is used as a holiday in several tests.
const TODAY = "2026-12-16";
const NO_HOLIDAYS: ReadonlySet<string> = new Set();

const CASUAL: LeaveTypeRules = {
  name: "Casual Leave",
  annualQuota: 12,
  allowHalfDay: true,
  allowNegativeBalance: false,
  maxConsecutiveDays: null,
  minNoticeDays: 0,
  requiresReasonAlways: true,
  attachmentRequiredAfterDays: null,
  countWeekendsAndHolidays: false,
  applicableGender: null,
  isActive: true,
};

function evaluate(over: Partial<Omit<EvaluateInput, "type">> & { type?: Partial<LeaveTypeRules> } = {}) {
  const { type, ...rest } = over;
  return evaluateLeaveRequest({
    today: TODAY,
    employee: { dateOfJoining: "2024-04-01", gender: "FEMALE", status: "ACTIVE" },
    type: { ...CASUAL, ...type },
    startDate: "2026-12-21",
    endDate: "2026-12-21",
    startHalf: "FULL",
    endHalf: "FULL",
    reason: "Family function",
    holidays: NO_HOLIDAYS,
    existing: [],
    balances: { "2026": { balance: 10, pending: 0 }, "2027": { balance: 12, pending: 0 } },
    ...rest,
  });
}

describe("dates", () => {
  it("validates calendar dates strictly", () => {
    assert.equal(isIsoDate("2026-02-28"), true);
    assert.equal(isIsoDate("2026-02-30"), false);
    assert.equal(isIsoDate("2026-2-3"), false);
    assert.equal(isIsoDate(20260101), false);
    assert.equal(isIsoDate("2024-02-29"), true);
    assert.equal(isIsoDate("2026-02-29"), false);
  });

  it("adds days across month and year ends and measures differences", () => {
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2026-03-01", -1), "2026-02-28");
    assert.equal(diffDays("2026-12-25", "2027-01-04"), 10);
    assert.equal(diffDays("2026-12-25", "2026-12-20"), -5);
  });

  it("works out today in India, not in UTC", () => {
    // 20:00 UTC on 15 Dec is already 01:30 on 16 Dec in India.
    assert.equal(istToday(new Date("2026-12-15T20:00:00Z")), "2026-12-16");
    assert.equal(istToday(new Date("2026-12-15T18:29:00Z")), "2026-12-15");
  });

  it("formats ranges and day counts for people", () => {
    assert.equal(formatDays(1), "1 day");
    assert.equal(formatDays(0.5), "0.5 day");
    assert.equal(formatDays(2.5), "2.5 days");
    assert.equal(formatDays(12), "12 days");
    assert.equal(formatDateRange("2026-12-22", "2026-12-22"), "22 Dec 2026");
    assert.equal(formatDateRange("2026-12-22", "2026-12-24"), "22 Dec to 24 Dec 2026");
    assert.equal(formatDateRange("2026-12-30", "2027-01-02"), "30 Dec 2026 to 2 Jan 2027");
  });
});

describe("weekly offs", () => {
  it("are Sundays and the 2nd and 4th Saturdays; Mon-Fri and the 1st, 3rd and 5th Saturdays work", () => {
    assert.equal(isWeeklyOff("2026-12-20"), true); // Sunday
    assert.equal(isWeeklyOff("2026-12-14"), false); // Monday
    assert.equal(isWeeklyOff("2026-12-18"), false); // Friday
    assert.equal(isWeeklyOff("2026-12-05"), false); // 1st Saturday
    assert.equal(isWeeklyOff("2026-12-12"), true); // 2nd Saturday
    assert.equal(isWeeklyOff("2026-12-19"), false); // 3rd Saturday
    assert.equal(isWeeklyOff("2026-12-26"), true); // 4th Saturday
  });
});

describe("half-day rules", () => {
  it("allows one day to be full, first half or second half and stores the same half at both ends", () => {
    assert.deepEqual(normaliseHalves("2026-12-21", "2026-12-21", "FULL", "FULL"), { ok: true, startHalf: "FULL", endHalf: "FULL" });
    assert.deepEqual(normaliseHalves("2026-12-21", "2026-12-21", "FIRST_HALF", "FULL"), { ok: true, startHalf: "FIRST_HALF", endHalf: "FIRST_HALF" });
    assert.deepEqual(normaliseHalves("2026-12-21", "2026-12-21", "SECOND_HALF", "SECOND_HALF"), { ok: true, startHalf: "SECOND_HALF", endHalf: "SECOND_HALF" });
  });

  it("refuses contradictory halves on a single day", () => {
    const r = normaliseHalves("2026-12-21", "2026-12-21", "FIRST_HALF", "SECOND_HALF");
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /choose one option/);
  });

  it("on several days only allows a second-half start and a first-half end", () => {
    assert.equal(normaliseHalves("2026-12-21", "2026-12-23", "SECOND_HALF", "FIRST_HALF").ok, true);
    const a = normaliseHalves("2026-12-21", "2026-12-23", "FIRST_HALF", "FULL");
    assert.equal(a.ok, false);
    if (!a.ok) assert.match(a.error, /start in the second half/);
    const b = normaliseHalves("2026-12-21", "2026-12-23", "FULL", "SECOND_HALF");
    assert.equal(b.ok, false);
    if (!b.ok) assert.match(b.error, /end in the first half/);
  });
});

describe("counting leave days", () => {
  const count = (startDate: string, endDate: string, extra: Partial<Parameters<typeof countLeaveDays>[0]> = {}) =>
    countLeaveDays({ startDate, endDate, startHalf: "FULL", endHalf: "FULL", holidays: NO_HOLIDAYS, ...extra });

  it("counts a single working day as one and a single half day as 0.5", () => {
    const one = count("2026-12-21", "2026-12-21");
    assert.equal(one.ok && one.days, 1);
    const half = count("2026-12-21", "2026-12-21", { startHalf: "FIRST_HALF", endHalf: "FIRST_HALF" });
    assert.equal(half.ok && half.days, 0.5);
  });

  it("skips the 2nd Saturday and Sunday inside a range (Fri to Mon is 2 days)", () => {
    const r = count("2026-12-11", "2026-12-14");
    assert.equal(r.ok && r.days, 2);
    if (r.ok) assert.deepEqual(r.lines.filter((l) => l.skipped).map((l) => l.date), ["2026-12-12", "2026-12-13"]);
  });

  it("counts the 3rd Saturday as a working day", () => {
    const r = count("2026-12-18", "2026-12-21");
    assert.equal(r.ok && r.days, 3); // Fri, Sat 19 (3rd Saturday), Mon; only Sunday is off
    if (r.ok) assert.deepEqual(r.lines.filter((l) => l.skipped).map((l) => l.date), ["2026-12-20"]);
  });

  it("counts a week Monday to Friday as 5 and Monday to next Monday as 6", () => {
    const week = count("2026-12-21", "2026-12-25");
    assert.equal(week.ok && week.days, 5);
    const nine = count("2026-12-21", "2026-12-28");
    assert.equal(nine.ok && nine.days, 6); // Sat 26 is the 4th Saturday (off), Sun 27 off
  });

  it("skips holidays, including one in the middle of a range", () => {
    const r = count("2026-12-24", "2026-12-28", { holidays: new Set(["2026-12-25"]) });
    // Thu 24, Fri 25 (holiday), Sat, Sun, Mon 28 -> 2 days
    assert.equal(r.ok && r.days, 2);
    if (r.ok) assert.deepEqual(r.lines.filter((l) => l.skipped === "holiday").map((l) => l.date), ["2026-12-25"]);
  });

  it("counts every calendar day when the type counts weekends and holidays (no skipping)", () => {
    const r = count("2026-12-24", "2026-12-28", { holidays: new Set(["2026-12-25"]), countOffDays: true });
    assert.equal(r.ok && r.days, 5);
  });

  it("charges 0.5 for a second-half start and a first-half end on a working range", () => {
    const r = count("2026-12-21", "2026-12-23", { startHalf: "SECOND_HALF", endHalf: "FIRST_HALF" });
    assert.equal(r.ok && r.days, 2); // 0.5 + 1 + 0.5
    const startOnly = count("2026-12-21", "2026-12-23", { startHalf: "SECOND_HALF" });
    assert.equal(startOnly.ok && startOnly.days, 2.5);
  });

  it("does not charge a half day that falls on a weekly off or a holiday", () => {
    // Starts on the 2nd Saturday in the second half, ends Monday: only Monday counts.
    const r = count("2026-12-12", "2026-12-14", { startHalf: "SECOND_HALF" });
    assert.equal(r.ok && r.days, 1);
    const holidayEnd = count("2026-12-24", "2026-12-25", { endHalf: "FIRST_HALF", holidays: new Set(["2026-12-25"]) });
    assert.equal(holidayEnd.ok && holidayEnd.days, 1);
  });

  it("gives zero for a weekend only", () => {
    const r = count("2026-12-12", "2026-12-13");
    assert.equal(r.ok && r.days, 0);
  });

  it("splits a range across the year boundary by leave year", () => {
    // Wed 30 Dec, Thu 31 Dec | Fri 1 Jan, Sat 2 Jan (1st Saturday, working), Sun off, Mon 4 Jan
    const r = count("2026-12-30", "2027-01-04");
    assert.equal(r.ok && r.days, 5);
    if (r.ok) assert.deepEqual(r.byYear, { "2026": 2, "2027": 3 });
  });

  it("splits half days to the right year too", () => {
    const r = count("2026-12-31", "2027-01-01", { startHalf: "SECOND_HALF", endHalf: "FIRST_HALF" });
    assert.equal(r.ok && r.days, 1);
    if (r.ok) assert.deepEqual(r.byYear, { "2026": 0.5, "2027": 0.5 });
  });

  it("rejects a reversed range, bad dates and absurdly long ranges", () => {
    const reversed = count("2026-12-22", "2026-12-21");
    assert.equal(reversed.ok, false);
    if (!reversed.ok) assert.match(reversed.error, /end date cannot be before/);
    assert.equal(count("2026-13-01", "2026-12-21").ok, false);
    assert.equal(count("2026-01-01", "2027-12-31").ok, false);
  });

  it("can use another weekly-off rule (the Settings module may supply it later)", () => {
    const r = count("2026-12-18", "2026-12-21", { isOff: (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay() === 0 });
    assert.equal(r.ok && r.days, 3); // Fri, Sat, Mon (Sunday off only)
  });
});

describe("overlap detection", () => {
  const req = (startDate: string, endDate: string, startHalf: "FULL" | "FIRST_HALF" | "SECOND_HALF" = "FULL", endHalf: "FULL" | "FIRST_HALF" | "SECOND_HALF" = "FULL") => ({ startDate, endDate, startHalf, endHalf });

  it("finds a clash when ranges share any day", () => {
    const existing = [req("2026-12-21", "2026-12-23")];
    assert.ok(findOverlap(req("2026-12-23", "2026-12-24"), existing));
    assert.ok(findOverlap(req("2026-12-18", "2026-12-21"), existing));
    assert.ok(findOverlap(req("2026-12-22", "2026-12-22"), existing));
  });

  it("finds nothing for neighbouring or distant ranges", () => {
    const existing = [req("2026-12-21", "2026-12-23")];
    assert.equal(findOverlap(req("2026-12-24", "2026-12-24"), existing), null);
    assert.equal(findOverlap(req("2026-12-18", "2026-12-20"), existing), null);
    assert.equal(findOverlap(req("2027-01-04", "2027-01-05"), existing), null);
  });

  it("lets a morning half day and an afternoon half day share a date", () => {
    const morning = [req("2026-12-21", "2026-12-21", "FIRST_HALF", "FIRST_HALF")];
    assert.equal(findOverlap(req("2026-12-21", "2026-12-21", "SECOND_HALF", "SECOND_HALF"), morning), null);
    assert.ok(findOverlap(req("2026-12-21", "2026-12-21", "FIRST_HALF", "FIRST_HALF"), morning));
    assert.ok(findOverlap(req("2026-12-21", "2026-12-21"), morning));
  });

  it("treats a range that ends at lunch as free in the afternoon", () => {
    const ends = [req("2026-12-21", "2026-12-23", "FULL", "FIRST_HALF")];
    assert.equal(findOverlap(req("2026-12-23", "2026-12-24", "SECOND_HALF", "FULL"), ends), null);
    assert.ok(findOverlap(req("2026-12-23", "2026-12-24"), ends));
  });

  it("reports how much of a day a request takes", () => {
    assert.equal(dayShare(req("2026-12-21", "2026-12-23"), "2026-12-22"), 1);
    assert.equal(dayShare(req("2026-12-21", "2026-12-21", "FIRST_HALF", "FIRST_HALF"), "2026-12-21"), 0.5);
    assert.equal(dayShare(req("2026-12-21", "2026-12-23"), "2026-12-24"), 0);
  });
});

describe("ledger and balance maths", () => {
  it("sums signed rows", () => {
    assert.equal(ledgerBalance([{ days: 12 }, { days: -2.5 }, { days: 2.5 }, { days: -1 }]), 11);
    assert.equal(ledgerBalance([]), 0);
    assert.equal(ledgerBalance([{ days: 0.1 }, { days: 0.2 }]), 0.3);
  });

  it("summarises the ledger by kind", () => {
    const s = summariseLedger([
      { kind: "GRANT", days: 12 },
      { kind: "CARRY_FORWARD", days: 3 },
      { kind: "DEBIT", days: -4 },
      { kind: "REVERSAL", days: 1 },
      { kind: "ADJUSTMENT", days: 2 },
      { kind: "EXPIRE", days: -1 },
    ]);
    assert.deepEqual(s, { granted: 12, accrued: 0, carriedForward: 3, adjusted: 2, used: 3, expired: 1, balance: 13 });
  });

  it("takes pending requests off what can still be requested", () => {
    assert.equal(availableDays(10, 3), 7);
    assert.equal(availableDays(2, 3), -1);
  });

  it("plans one reversal per year for what is still debited, and never reverses twice", () => {
    const debits = [
      { kind: "DEBIT" as const, year: 2026, days: -2 },
      { kind: "DEBIT" as const, year: 2027, days: -1.5 },
    ];
    assert.deepEqual(planReversals(debits), [
      { year: 2026, days: 2 },
      { year: 2027, days: 1.5 },
    ]);
    assert.deepEqual(planReversals([...debits, { kind: "REVERSAL", year: 2026, days: 2 }, { kind: "REVERSAL", year: 2027, days: 1.5 }]), []);
    assert.deepEqual(planReversals([...debits, { kind: "REVERSAL", year: 2026, days: 2 }]), [{ year: 2027, days: 1.5 }]);
    assert.deepEqual(planReversals([]), []);
  });
});

describe("yearly grant and pro-rata", () => {
  it("rounds to the nearest half day, halves rounding up", () => {
    assert.equal(roundToHalf(1.24), 1);
    assert.equal(roundToHalf(1.25), 1.5);
    assert.equal(roundToHalf(1.74), 1.5);
    assert.equal(roundToHalf(1.75), 2);
    assert.equal(roundToHalf(0.2), 0);
  });

  it("gives the full quota to anyone who joined before the year or on 1 January", () => {
    assert.equal(proRataQuota(12, "2024-04-01", 2026), 12);
    assert.equal(proRataQuota(12, "2026-01-01", 2026), 12);
  });

  it("pro-rates from the joining date (joining day included) over the days in the year", () => {
    // 1 Jul 2026: 184 days left -> 12 x 184/365 = 6.05 -> 6
    assert.equal(proRataQuota(12, "2026-07-01", 2026), 6);
    // 1 Oct 2026: 92 days -> 3.02 -> 3
    assert.equal(proRataQuota(12, "2026-10-01", 2026), 3);
    // 1 Mar 2026: 306 days -> 10.06 -> 10
    assert.equal(proRataQuota(12, "2026-03-01", 2026), 10);
    // 16 Nov 2026: 45 days, quota 15 -> 1.85 -> 2
    assert.equal(proRataQuota(15, "2026-11-16", 2026), 2);
    // 31 Dec 2026: 1 day -> 0.03 -> 0
    assert.equal(proRataQuota(12, "2026-12-31", 2026), 0);
  });

  it("uses 366 days in a leap year", () => {
    // 1 Jul 2028: 184 days of 366 -> 6.03 -> 6; 2 Jan 2028: 365/366 x 12 = 11.97 -> 12
    assert.equal(proRataQuota(12, "2028-07-01", 2028), 6);
    assert.equal(proRataQuota(12, "2028-01-02", 2028), 12);
    assert.equal(proRataQuota(366, "2028-01-02", 2028), 365);
  });

  it("gives nothing to someone who joined after the year ended", () => {
    assert.equal(proRataQuota(12, "2027-01-04", 2026), 0);
  });

  it("works for half-day quotas and keeps one decimal", () => {
    assert.equal(proRataQuota(7.5, "2026-07-01", 2026), 4);
    assert.equal(proRataQuota(7.5, "2025-07-01", 2026), 7.5);
  });

  it("checks which years a grant can be created for", () => {
    const base = { today: TODAY, dateOfJoining: "2026-07-01" };
    assert.equal(grantYearProblem({ ...base, year: 2026 }), null);
    assert.equal(grantYearProblem({ ...base, year: 2027 }), null);
    assert.match(grantYearProblem({ ...base, year: 2028 }) ?? "", /Choose a year/);
    assert.match(grantYearProblem({ ...base, year: 2025 }) ?? "", /joined after/);
    assert.match(grantYearProblem({ ...base, year: 2026, dateOfLeaving: "2025-12-31" }) ?? "", /already left/);
    assert.equal(grantYearProblem({ ...base, year: 2026, dateOfLeaving: "2026-09-30" }), null);
  });

  it("builds stable idempotency keys", () => {
    assert.equal(grantKey("e1", "t1", 2026), "grant:e1:t1:2026");
    assert.equal(carryKey("e1", "t1", 2027), "carry:e1:t1:2027");
    assert.equal(debitKey("r1", 2026), "debit:r1:2026");
    assert.equal(reversalKey("r1", 2027), "reversal:r1:2027");
    assert.notEqual(grantKey("e1", "t1", 2026), grantKey("e1", "t1", 2027));
  });
});

describe("carry-forward cap", () => {
  it("carries the unused balance up to the limit", () => {
    assert.equal(carryForwardDays(8, 5), 5);
    assert.equal(carryForwardDays(3, 5), 3);
    assert.equal(carryForwardDays(5, 5), 5);
  });

  it("never carries a negative or zero balance, and nothing when the limit is zero", () => {
    assert.equal(carryForwardDays(-2, 5), 0);
    assert.equal(carryForwardDays(0, 5), 0);
    assert.equal(carryForwardDays(9, 0), 0);
  });

  it("keeps half days", () => {
    assert.equal(carryForwardDays(7.5, 10), 7.5);
    assert.equal(carryForwardDays(12, 7.5), 7.5);
  });
});

describe("evaluating a leave request", () => {
  it("accepts a normal single day and reports the balance after it", () => {
    const r = evaluate();
    assert.equal(r.ok, true);
    assert.equal(r.days, 1);
    assert.deepEqual(r.balanceAfter, { "2026": 9 });
  });

  it("explains a weekend-only request", () => {
    const r = evaluate({ startDate: "2026-12-26", endDate: "2026-12-27" });
    assert.equal(r.ok, false);
    assert.match(r.errors.join(" "), /all weekly offs or holidays/);
  });

  it("counts a range over a weekend and a holiday and warns about the skipped days", () => {
    const r = evaluate({ startDate: "2026-12-24", endDate: "2026-12-28", holidays: new Set(["2026-12-25"]) });
    assert.equal(r.ok, true);
    assert.equal(r.days, 2);
    assert.match(r.warnings.join(" "), /3 days are not counted/);
  });

  it("splits balances across two leave years and checks each one", () => {
    const ok = evaluate({ startDate: "2026-12-30", endDate: "2027-01-01", balances: { "2026": { balance: 2, pending: 0 }, "2027": { balance: 1, pending: 0 } } });
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.byYear, { "2026": 2, "2027": 1 });
    assert.deepEqual(ok.balanceAfter, { "2026": 0, "2027": 0 });
    const short = evaluate({ startDate: "2026-12-30", endDate: "2027-01-01", balances: { "2026": { balance: 1, pending: 0 }, "2027": { balance: 1, pending: 0 } } });
    assert.equal(short.ok, false);
    assert.match(short.errors.join(" "), /only 1 day of Casual Leave left for 2026/);
  });

  it("refuses when the balance is not enough, with the exact numbers", () => {
    const r = evaluate({ startDate: "2026-12-21", endDate: "2026-12-25", balances: { "2026": { balance: 3, pending: 0 } } });
    assert.equal(r.ok, false);
    assert.match(r.errors[0], /only 3 days of Casual Leave left for 2026, and this request needs 5 days/);
  });

  it("takes requests waiting for approval into account", () => {
    const r = evaluate({ startDate: "2026-12-21", endDate: "2026-12-22", balances: { "2026": { balance: 3, pending: 2 } } });
    assert.equal(r.ok, false);
    assert.match(r.errors[0], /only 1 day.*2 days more are already waiting for approval/);
  });

  it("says plainly when nothing is left", () => {
    const r = evaluate({ balances: { "2026": { balance: 0, pending: 0 } } });
    assert.match(r.errors[0], /no Casual Leave left for 2026/);
  });

  it("allows a negative balance only when the type allows it, and warns", () => {
    const r = evaluate({ type: { allowNegativeBalance: true }, balances: { "2026": { balance: 0, pending: 0 } } });
    assert.equal(r.ok, true);
    assert.deepEqual(r.balanceAfter, { "2026": -1 });
    assert.match(r.warnings.join(" "), /below zero/);
  });

  it("enforces the notice period using calendar days", () => {
    const type = { minNoticeDays: 7 };
    const early = evaluate({ type, startDate: "2026-12-21" });
    assert.equal(early.ok, false);
    assert.match(early.errors.join(" "), /at least 7 days of notice.*23 Dec 2026/);
    assert.equal(evaluate({ type, startDate: "2026-12-23", endDate: "2026-12-23" }).ok, true);
    assert.equal(evaluate({ type: { minNoticeDays: 1 }, startDate: "2026-12-17", endDate: "2026-12-17" }).ok, true);
    assert.match(evaluate({ type: { minNoticeDays: 1 }, startDate: "2026-12-16", endDate: "2026-12-16" }).errors.join(" "), /1 day of notice/);
  });

  it("enforces the maximum days at a time", () => {
    const r = evaluate({ type: { maxConsecutiveDays: 3 }, startDate: "2026-12-21", endDate: "2026-12-24" });
    assert.equal(r.ok, false);
    assert.match(r.errors.join(" "), /at most 3 days at a time.*4 days/);
    assert.equal(evaluate({ type: { maxConsecutiveDays: 3 }, startDate: "2026-12-21", endDate: "2026-12-23" }).ok, true);
  });

  it("applies the half-day switch of the type", () => {
    const r = evaluate({ type: { allowHalfDay: false }, startHalf: "FIRST_HALF", endHalf: "FIRST_HALF" });
    assert.equal(r.ok, false);
    assert.match(r.errors.join(" "), /does not allow half days/);
    const ok = evaluate({ startHalf: "SECOND_HALF", endHalf: "SECOND_HALF" });
    assert.equal(ok.days, 0.5);
    assert.deepEqual(ok.balanceAfter, { "2026": 9.5 });
  });

  it("enforces gender applicability with a helpful message when no gender is recorded", () => {
    const type = { name: "Maternity Leave", applicableGender: "FEMALE" as const };
    const male = evaluate({ type, employee: { dateOfJoining: "2024-04-01", gender: "MALE", status: "ACTIVE" } });
    assert.equal(male.ok, false);
    assert.match(male.errors[0], /not available for your employee record/);
    const unknown = evaluate({ type, employee: { dateOfJoining: "2024-04-01", gender: null, status: "ACTIVE" } });
    assert.match(unknown.errors[0], /no gender is recorded/);
    assert.equal(evaluate({ type }).ok, true);
  });

  it("requires a reason only when the type says so", () => {
    assert.match(evaluate({ reason: " " }).errors.join(" "), /give a reason/);
    assert.equal(evaluate({ reason: "", type: { requiresReasonAlways: false } }).ok, true);
    assert.match(evaluate({ reason: "x".repeat(501) }).errors.join(" "), /at most 500 characters/);
  });

  it("refuses overlapping requests and names the clashing dates", () => {
    const r = evaluate({ existing: [{ startDate: "2026-12-21", endDate: "2026-12-22", startHalf: "FULL", endHalf: "FULL" }], startDate: "2026-12-22", endDate: "2026-12-23" });
    assert.equal(r.ok, false);
    assert.match(r.errors.join(" "), /already have leave from 21 Dec to 22 Dec 2026/);
  });

  it("refuses dates before joining, too long ago, or beyond next year", () => {
    assert.match(evaluate({ employee: { dateOfJoining: "2026-12-20", gender: null, status: "ACTIVE" }, startDate: "2026-12-18", endDate: "2026-12-18" }).errors.join(" "), /joined on 20 Dec 2026/);
    const old = addDays(TODAY, -(MAX_BACKDATE_DAYS + 1));
    assert.match(evaluate({ startDate: old, endDate: old }).errors.join(" "), /up to 30 days after it started/);
    const limit = addDays(TODAY, -MAX_BACKDATE_DAYS);
    assert.equal(evaluate({ startDate: limit, endDate: limit }).errors.join(" ").includes("days after it started"), false);
    assert.match(evaluate({ startDate: "2028-01-03", endDate: "2028-01-03" }).errors.join(" "), /up to 31 Dec 2027/);
  });

  it("blocks employees who have left and inactive types", () => {
    assert.match(evaluate({ employee: { dateOfJoining: "2024-04-01", gender: null, status: "EXITED" } }).errors[0], /have left/);
    assert.match(evaluate({ type: { isActive: false } }).errors[0], /not available right now/);
  });

  it("asks for the proof declaration only above the threshold", () => {
    const type = { name: "Sick Leave", attachmentRequiredAfterDays: 2, proofNote: "a medical certificate" };
    const short = evaluate({ type, startDate: "2026-12-21", endDate: "2026-12-22" });
    assert.equal(short.ok, true);
    const long = evaluate({ type, startDate: "2026-12-21", endDate: "2026-12-23" });
    assert.equal(long.ok, false);
    assert.match(long.errors.join(" "), /more than 2 days of Sick Leave, tick the declaration.*a medical certificate/);
    const declared = evaluate({ type, startDate: "2026-12-21", endDate: "2026-12-23", details: { proofDeclared: true } });
    assert.equal(declared.ok, true);
  });

  it("reports several problems at once", () => {
    const r = evaluate({ reason: "", type: { maxConsecutiveDays: 1 }, startDate: "2026-12-21", endDate: "2026-12-23" });
    assert.ok(r.errors.length >= 2);
  });
});

describe("cancelling", () => {
  const base = { today: TODAY, actorIsOwner: true, actorRole: "STAFF" as const, reason: "" };

  it("lets the owner cancel a pending request without a reason", () => {
    assert.deepEqual(checkCancel({ ...base, status: "PENDING", startDate: "2026-12-21" }), { ok: true, needsApprovalCancel: true, reverses: false });
  });

  it("lets the owner cancel an approved leave that has not started, and returns the days", () => {
    assert.deepEqual(checkCancel({ ...base, status: "APPROVED", startDate: "2026-12-17" }), { ok: true, needsApprovalCancel: false, reverses: true });
  });

  it("keeps cancellation of started leave for HR", () => {
    const own = checkCancel({ ...base, status: "APPROVED", startDate: TODAY });
    assert.equal(own.ok, false);
    if (!own.ok) assert.match(own.error, /only HR/);
    assert.equal(checkCancel({ ...base, status: "APPROVED", startDate: "2026-12-10" }).ok, false);
    assert.equal(checkCancel({ ...base, status: "APPROVED", startDate: "2026-12-10", actorIsOwner: false, actorRole: "HR", reason: "Employee was at work" }).ok, true);
  });

  it("asks HR for a reason when they cancel someone else's leave", () => {
    const r = checkCancel({ ...base, status: "APPROVED", startDate: "2026-12-21", actorIsOwner: false, actorRole: "HR" });
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /give a reason/);
    assert.equal(checkCancel({ ...base, status: "PENDING", startDate: "2026-12-21", actorIsOwner: false, actorRole: "HR", reason: "Duplicate request" }).ok, true);
  });

  it("refuses other people, and requests that are already final", () => {
    assert.equal(checkCancel({ ...base, status: "PENDING", startDate: "2026-12-21", actorIsOwner: false, actorRole: "ADMIN", reason: "no" }).ok, false);
    assert.equal(checkCancel({ ...base, status: "PENDING", startDate: "2026-12-21", actorIsOwner: false, actorRole: "STAFF", reason: "no" }).ok, false);
    assert.equal(checkCancel({ ...base, status: "PENDING", startDate: "2026-12-21", actorIsOwner: false, actorRole: "FINANCE", reason: "no" }).ok, false);
    assert.equal(checkCancel({ ...base, status: "REJECTED", startDate: "2026-12-21" }).ok, false);
    assert.equal(checkCancel({ ...base, status: "CANCELLED", startDate: "2026-12-21" }).ok, false);
  });
});

describe("manual adjustments", () => {
  const ok = { reason: "Worked on a holiday", currentBalance: 4, allowNegativeBalance: false };

  it("accepts whole and half days in both directions", () => {
    assert.equal(checkAdjustment({ ...ok, days: 1 }), null);
    assert.equal(checkAdjustment({ ...ok, days: 0.5 }), null);
    assert.equal(checkAdjustment({ ...ok, days: -4 }), null);
  });

  it("needs a non-zero amount, half-day steps and a reason", () => {
    assert.match(checkAdjustment({ ...ok, days: 0 }) ?? "", /Enter the number of days/);
    assert.match(checkAdjustment({ ...ok, days: 0.3 }) ?? "", /whole or half days/);
    assert.match(checkAdjustment({ ...ok, days: 1, reason: " " }) ?? "", /give a reason/);
    assert.match(checkAdjustment({ ...ok, days: 400 }) ?? "", /at most 365/);
  });

  it("will not take a balance below zero unless the type allows it", () => {
    assert.match(checkAdjustment({ ...ok, days: -5 }) ?? "", /below zero.*at most 4 days/);
    assert.equal(checkAdjustment({ ...ok, days: -5, allowNegativeBalance: true }), null);
  });
});

describe("month calendar", () => {
  it("parses and shifts months", () => {
    assert.deepEqual(parseMonth("2026-12"), { year: 2026, month: 12 });
    assert.equal(parseMonth("2026-13"), null);
    assert.equal(parseMonth("nope"), null);
    assert.deepEqual(shiftMonth(2026, 12, 1), { year: 2027, month: 1 });
    assert.deepEqual(shiftMonth(2026, 1, -1), { year: 2025, month: 12 });
  });

  it("builds Monday-first weeks that cover the month", () => {
    const weeks = monthGrid(2026, 12);
    assert.ok(weeks.every((w) => w.length === 7));
    assert.equal(weeks[0][0].date, "2026-11-30"); // Dec 1 2026 is a Tuesday
    assert.equal(weeks[0][0].inMonth, false);
    assert.equal(weeks[0][1].date, "2026-12-01");
    const days = weeks.flat().filter((c) => c.inMonth);
    assert.equal(days.length, 31);
    assert.equal(weeks.flat().at(-1)?.date, "2027-01-03");
    // February 2027 starts on a Monday and has exactly four weeks
    assert.equal(monthGrid(2027, 2).length, 4);
  });
});

describe("validation schemas", () => {
  const goodType = {
    name: "  Casual   Leave ",
    code: "cl",
    annualQuota: 12,
    isPaid: true,
    allowHalfDay: true,
    carryForwardLimit: 0,
    allowNegativeBalance: false,
    maxConsecutiveDays: null,
    minNoticeDays: 0,
    requiresReasonAlways: true,
    attachmentRequiredAfterDays: null,
    countWeekendsAndHolidays: false,
    applicableGender: null,
    sortOrder: 0,
    accrualMode: "UPFRONT",
    accrualPerMonth: 0,
    maxAccumulation: null,
    advanceDaysAllowed: 0,
    allowClubbing: true,
    lifetimeLimitCount: null,
    applicableEmploymentTypes: [],
    allowBackdated: true,
    requiredFields: [],
    entitlementDaysPerEvent: null,
    validWithinDaysOfEvent: null,
    earliestStartDaysBeforeEvent: null,
    proofNote: null,
    blockedDuringNotice: false,
    prerequisiteTypeCode: null,
    proRataFirstYear: true,
  };

  it("normalises a leave type", () => {
    const r = leaveTypeSchema.safeParse(goodType);
    assert.equal(r.success, true);
    if (r.success) {
      assert.equal(r.data.name, "Casual Leave");
      assert.equal(r.data.code, "CL");
    }
  });

  it("rejects bad quotas, codes and optional numbers with friendly messages", () => {
    const msg = (over: object) => {
      const r = leaveTypeSchema.safeParse({ ...goodType, ...over });
      return r.success ? "" : (r.error.issues[0]?.message ?? "");
    };
    assert.match(msg({ annualQuota: -1 }), /cannot be negative/);
    assert.match(msg({ annualQuota: 12.3 }), /whole or half/);
    assert.match(msg({ annualQuota: 400 }), /at most 365/);
    assert.match(msg({ code: "a b" }), /1 to 10 characters/);
    assert.match(msg({ name: "x" }), /at least 2 characters/);
    assert.match(msg({ maxConsecutiveDays: 0 }), /at least 1/);
    assert.match(msg({ minNoticeDays: -2 }), /cannot be negative/);
    assert.match(msg({ applicableGender: "ROBOT" }), /./);
  });

  it("validates an application", () => {
    const base = { leaveTypeId: "7b0a4a3c-6f6c-4a1a-9d5d-2b0f7c9f1a11", startDate: "2026-12-21", endDate: "2026-12-22", startHalf: "FULL", endHalf: "FULL", reason: " Trip " };
    const ok = applySchema.safeParse(base);
    assert.equal(ok.success && ok.data.reason, "Trip");
    assert.equal(applySchema.safeParse({ ...base, startDate: "2026-02-30" }).success, false);
    assert.equal(applySchema.safeParse({ ...base, leaveTypeId: "nope" }).success, false);
    assert.equal(applySchema.safeParse({ ...base, startHalf: "MIDDLE" }).success, false);
    assert.equal(applySchema.safeParse({ ...base, reason: "x".repeat(501) }).success, false);
  });

  it("validates an adjustment", () => {
    const adj = { employeeId: "7b0a4a3c-6f6c-4a1a-9d5d-2b0f7c9f1a11", leaveTypeId: "7b0a4a3c-6f6c-4a1a-9d5d-2b0f7c9f1a12", year: 2026, days: -1.5, reason: "Correction" };
    assert.equal(adjustSchema.safeParse(adj).success, true);
    assert.equal(adjustSchema.safeParse({ ...adj, year: 1999 }).success, false);
  });
});

describe("SolidCAM policy leave types", () => {
  it("are valid, unique and cover the policy", () => {
    const names = new Set<string>();
    const codes = new Set<string>();
    for (const t of POLICY_LEAVE_TYPES) {
      const parsed = leaveTypeSchema.safeParse(t);
      assert.equal(parsed.success, true, `${t.name}: ${parsed.success ? "" : parsed.error.issues[0]?.message}`);
      assert.ok(!names.has(t.name) && !codes.has(t.code), t.name);
      names.add(t.name);
      codes.add(t.code);
    }
    assert.deepEqual([...codes], ["AL", "CL", "MRG", "PAT", "MAT", "MAT-ADO", "MAT-MSC", "MAT-TUB", "MAT-CRI", "SPL", "BRV", "LOP", "INT"]);
  });
});

describe("request list filters", () => {
  it("parses safely and ignores junk", () => {
    const f = parseLeaveFilters({ status: "APPROVED", type: "not-a-uuid", q: "  asha   p ", from: "2026-13-01", to: "2026-12-31", page: "-2" });
    assert.deepEqual(f, { status: "APPROVED", typeId: "", q: "asha p", from: "", to: "2026-12-31", page: 1 });
    assert.equal(parseLeaveFilters({ status: "WHATEVER" }).status, "");
    assert.equal(hasLeaveFilters(parseLeaveFilters({})), false);
    assert.equal(LEAVE_PAGE_SIZE > 0, true);
  });

  it("builds links that keep the filters", () => {
    const f = parseLeaveFilters({ status: "PENDING", q: "asha" });
    assert.equal(leaveListHref(f, 3), "/modules/leave/requests?status=PENDING&q=asha&page=3");
    assert.equal(leaveListHref(parseLeaveFilters({}), 1), "/modules/leave/requests");
  });
});

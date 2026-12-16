import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { POLICY_LEAVE_TYPES } from "./policy";
import {
  ATTENDANCE_CYCLE,
  accrualForMonth,
  accrualKey,
  carryForwardDays,
  completedMonths,
  deriveEvaluationContext,
  describeTypeRules,
  evaluateLeaveRequest,
  formatDays,
  isAdjacentLeave,
  isWeeklyOff,
  planAccruals,
  proRataQuota,
  saturdayNumber,
  type EmployeeFacts,
  type EvaluateInput,
  type ExistingLeave,
  type LeaveTypeRules,
  type RequestFact,
} from "./rules";

// 2026-12-16 is a Wednesday. December 2026: Saturdays are the 5th (1st), 12th (2nd, off), 19th (3rd), 26th (4th, off).
const TODAY = "2026-12-16";
const NO_HOLIDAYS: ReadonlySet<string> = new Set();

function rulesOf(code: string): LeaveTypeRules {
  const t = POLICY_LEAVE_TYPES.find((x) => x.code === code);
  assert.ok(t, `policy type ${code}`);
  return { ...t, id: code } as LeaveTypeRules;
}

const WOMAN: EmployeeFacts = { dateOfJoining: "2024-04-01", gender: "FEMALE", status: "ACTIVE", employmentType: "FULL_TIME" };
const MAN: EmployeeFacts = { ...WOMAN, gender: "MALE" };

function ev(code: string, over: Partial<Omit<EvaluateInput, "type">> = {}) {
  return evaluateLeaveRequest({
    today: TODAY,
    employee: MAN,
    type: rulesOf(code),
    startDate: "2026-12-21",
    endDate: "2026-12-21",
    startHalf: "FULL",
    endHalf: "FULL",
    reason: "Personal work",
    holidays: NO_HOLIDAYS,
    existing: [],
    balances: { "2026": { balance: 10, pending: 0 }, "2027": { balance: 10, pending: 0 } },
    ...over,
  });
}

const all = (r: { errors: string[] }) => r.errors.join(" | ");

describe("weekly offs: Sundays and the even Saturdays", () => {
  it("names the Saturday of the month by its day number", () => {
    assert.equal(saturdayNumber("2026-12-05"), 1);
    assert.equal(saturdayNumber("2026-12-12"), 2);
    assert.equal(saturdayNumber("2026-12-19"), 3);
    assert.equal(saturdayNumber("2026-12-26"), 4);
    assert.equal(saturdayNumber("2026-10-31"), 5);
    assert.equal(saturdayNumber("2026-12-16"), 0);
  });

  it("treats the 1st, 3rd and 5th Saturday as working days and the 2nd and 4th as off", () => {
    assert.deepEqual(["2026-10-03", "2026-10-10", "2026-10-17", "2026-10-24", "2026-10-31"].map(isWeeklyOff), [false, true, false, true, false]);
    assert.deepEqual(["2027-01-02", "2027-01-09", "2027-01-16", "2027-01-23", "2027-01-30"].map(isWeeklyOff), [false, true, false, true, false]);
  });

  it("makes every Sunday off and every Monday to Friday working", () => {
    for (let d = 1; d <= 31; d++) {
      const iso = `2026-12-${String(d).padStart(2, "0")}`;
      const dow = new Date(`${iso}T00:00:00Z`).getUTCDay();
      if (dow === 0) assert.equal(isWeeklyOff(iso), true, iso);
      if (dow >= 1 && dow <= 5) assert.equal(isWeeklyOff(iso), false, iso);
    }
  });

  it("records the attendance cycle (25th to 24th) for the attendance module", () => {
    assert.deepEqual(ATTENDANCE_CYCLE, { startDay: 25, endDay: 24 });
  });
});

describe("monthly accrual maths", () => {
  it("gives the full month after joining, nothing before, and a split on the joining month (assumption: 15th)", () => {
    const base = { perMonth: 1.25, dateOfJoining: "2026-03-15" };
    assert.equal(accrualForMonth({ ...base, year: 2026, month: 2 }), 0);
    assert.equal(accrualForMonth({ ...base, year: 2026, month: 3 }), 1.25); // joined on the 15th: full
    assert.equal(accrualForMonth({ ...base, dateOfJoining: "2026-03-16", year: 2026, month: 3 }), 0.625); // joined after the 15th: half
    assert.equal(accrualForMonth({ ...base, year: 2026, month: 4 }), 1.25);
    assert.equal(accrualForMonth({ ...base, dateOfJoining: "2026-03-01", year: 2026, month: 3 }), 1.25);
    assert.equal(accrualForMonth({ perMonth: 1, dateOfJoining: "2026-03-20", year: 2026, month: 3 }), 0.5);
  });

  it("stops after the last working day", () => {
    const base = { perMonth: 1.25, dateOfJoining: "2020-01-01", dateOfLeaving: "2026-06-10" };
    assert.equal(accrualForMonth({ ...base, year: 2026, month: 5 }), 1.25);
    assert.equal(accrualForMonth({ ...base, year: 2026, month: 6 }), 0);
    assert.equal(accrualForMonth({ ...base, dateOfLeaving: "2026-06-30", year: 2026, month: 6 }), 1.25);
  });

  it("counts a month as complete only once its last day has come", () => {
    assert.equal(completedMonths("2026-12-16", { year: 2026, month: 1 }).length, 11);
    assert.equal(completedMonths("2026-12-30", { year: 2026, month: 1 }).length, 11);
    assert.equal(completedMonths("2026-12-31", { year: 2026, month: 1 }).length, 12);
    assert.equal(completedMonths("2027-01-05", { year: 2026, month: 1 }).length, 12);
    assert.deepEqual(completedMonths("2026-02-28", { year: 2026, month: 1 }), [{ year: 2026, month: 1 }, { year: 2026, month: 2 }]);
  });

  it("adds up to 15 days over a full year (12 x 1.25)", () => {
    const plan = planAccruals({
      perMonth: 1.25,
      maxAccumulation: 20,
      dateOfJoining: "2025-01-01",
      months: completedMonths("2026-12-31", { year: 2026, month: 1 }),
      balanceByYear: { 2026: 0 },
      posted: new Set(),
    });
    assert.equal(plan.length, 12);
    assert.equal(plan.reduce((s, p) => s + p.days, 0), 15);
    assert.ok(plan.every((p) => !p.capped));
  });

  it("is idempotent: months that already have a row are skipped", () => {
    const months = completedMonths("2026-12-31", { year: 2026, month: 1 });
    const posted = new Set(["2026-01", "2026-02", "2026-03"]);
    const plan = planAccruals({ perMonth: 1.25, maxAccumulation: 20, dateOfJoining: "2020-01-01", months, balanceByYear: { 2026: 3.75 }, posted });
    assert.equal(plan.length, 9);
    assert.equal(plan[0].month, 4);
  });

  it("never lets carry-forward plus accrual go above the maximum accumulation", () => {
    // 8 days were carried (more than the policy's 5, e.g. a manual adjustment): only 12 more fit under 20.
    const plan = planAccruals({
      perMonth: 1.25,
      maxAccumulation: 20,
      dateOfJoining: "2020-01-01",
      months: completedMonths("2027-12-31", { year: 2027, month: 1 }),
      balanceByYear: { 2027: 8 },
      posted: new Set(),
    });
    const total = plan.reduce((s, p) => s + p.days, 0);
    assert.equal(total, 12);
    assert.equal(plan.filter((p) => p.capped).length, 3); // month 10 cut to 0.75, months 11 and 12 cut to 0
    assert.equal(plan[9].days, 0.75);
    assert.equal(plan[11].days, 0);
  });

  it("pro-rates a joiner: half in the joining month when joined after the 15th", () => {
    const plan = planAccruals({
      perMonth: 1.25,
      maxAccumulation: 20,
      dateOfJoining: "2026-03-20",
      months: completedMonths("2026-12-31", { year: 2026, month: 1 }),
      balanceByYear: { 2026: 0 },
      posted: new Set(),
    });
    assert.equal(plan.length, 10); // March to December
    assert.equal(plan[0].days, 0.625);
    assert.equal(plan.reduce((s, p) => s + p.days, 0), 11.875);
  });

  it("builds the idempotency key per employee, type and month", () => {
    assert.equal(accrualKey("e1", "t1", 2026, 3), "accrual:e1:t1:2026-03");
  });

  it("carries forward at most the limit and never above the maximum accumulation", () => {
    assert.equal(carryForwardDays(12, 5), 5);
    assert.equal(carryForwardDays(3, 5), 3);
    assert.equal(carryForwardDays(-2, 5), 0);
    assert.equal(carryForwardDays(12, 5, 20, 0), 5);
    assert.equal(carryForwardDays(12, 5, 20, 17), 3);
    assert.equal(carryForwardDays(12, 5, 20, 25), 0);
    assert.equal(carryForwardDays(40, 365, null, 0), 40);
  });

  it("formats quarter and eighth days exactly", () => {
    assert.equal(formatDays(1.25), "1.25 days");
    assert.equal(formatDays(0.625), "0.625 day");
    assert.equal(formatDays(13.75), "13.75 days");
  });

  it("does not pro-rate a type that is given in full to joiners (Special Leave)", () => {
    assert.equal(proRataQuota(1, "2026-10-01", 2026, false), 1);
    assert.equal(proRataQuota(8, "2026-07-01", 2026), 4);
    assert.equal(proRataQuota(8, "2026-07-01", 2026, true), 4);
  });
});

describe("Annual Leave (AL)", () => {
  it("lets the balance run up to 5 days negative in advance of accrual, and no further", () => {
    const five = ev("AL", { startDate: "2026-12-21", endDate: "2026-12-25", balances: { "2026": { balance: 0, pending: 0 } } });
    assert.equal(five.ok, true, all(five));
    assert.equal(five.days, 5);
    assert.deepEqual(five.balanceAfter, { "2026": -5 });
    assert.match(five.warnings.join(" "), /advance leave/);
    const six = ev("AL", { startDate: "2026-12-21", endDate: "2026-12-28", balances: { "2026": { balance: 0, pending: 0 } } });
    assert.equal(six.days, 6);
    assert.equal(six.ok, false);
    assert.match(all(six), /up to 5 days in advance/);
  });

  it("counts earned days first, then the 5 advance days", () => {
    const r = ev("AL", { startDate: "2026-12-21", endDate: "2026-12-28", balances: { "2026": { balance: 1.25, pending: 0 } } });
    assert.equal(r.ok, true, all(r));
    assert.deepEqual(r.balanceAfter, { "2026": -4.75 });
  });

  it("allows half days", () => {
    const r = ev("AL", { startHalf: "FIRST_HALF", endHalf: "FIRST_HALF" });
    assert.equal(r.ok, true, all(r));
    assert.equal(r.days, 0.5);
  });

  it("cannot be taken while serving the notice period, unless HR makes an exception with a reason", () => {
    const onNotice: EmployeeFacts = { ...MAN, status: "ON_NOTICE" };
    const blocked = ev("AL", { employee: onNotice });
    assert.equal(blocked.ok, false);
    assert.match(all(blocked), /notice period/);
    const noReason = ev("AL", { employee: onNotice, override: { reason: "ok" } });
    assert.equal(noReason.ok, false);
    assert.match(all(noReason), /reason for the exception/);
    const excepted = ev("AL", { employee: onNotice, override: { reason: "Approved by Head-HR, handover done" } });
    assert.equal(excepted.ok, true, all(excepted));
    assert.equal(excepted.waived.length, 1);
    assert.match(excepted.warnings.join(" "), /Exception applied.*notice period/);
  });

  it("has to be applied for on or before its first day, unless HR makes an exception", () => {
    const late = ev("AL", { startDate: "2026-12-15", endDate: "2026-12-15" });
    assert.equal(late.ok, false);
    assert.match(all(late), /on or before its first day/);
    assert.equal(ev("AL", { startDate: "2026-12-15", endDate: "2026-12-15", override: { reason: "Forgot to apply, approved" } }).ok, true);
  });

  it("is not available to interns", () => {
    const r = ev("AL", { employee: { ...MAN, employmentType: "INTERN" } });
    assert.equal(r.ok, false);
    assert.match(all(r), /not available for your employment type/);
  });

  it("an exception never waives the balance rule", () => {
    const r = ev("AL", { startDate: "2026-12-21", endDate: "2026-12-28", balances: { "2026": { balance: 0, pending: 0 } }, override: { reason: "Approved by Head-HR" } });
    assert.equal(r.ok, false);
    assert.match(all(r), /in advance/);
  });
});

describe("Casual Leave (CL)", () => {
  it("allows at most 3 days in a row", () => {
    assert.equal(ev("CL", { startDate: "2026-12-21", endDate: "2026-12-23", details: { proofDeclared: true } }).ok, true);
    const four = ev("CL", { startDate: "2026-12-21", endDate: "2026-12-24", details: { proofDeclared: true } });
    assert.equal(four.ok, false);
    assert.match(all(four), /at most 3 days/);
  });

  it("needs the medical-certificate declaration only for more than 2 days", () => {
    assert.equal(ev("CL", { startDate: "2026-12-21", endDate: "2026-12-22" }).ok, true);
    const three = ev("CL", { startDate: "2026-12-21", endDate: "2026-12-23" });
    assert.equal(three.ok, false);
    assert.match(all(three), /more than 2 days of Casual Leave, tick the declaration.*medical certificate/);
    assert.equal(ev("CL", { startDate: "2026-12-21", endDate: "2026-12-23", details: { proofDeclared: true } }).ok, true);
  });

  it("allows half days, and can be applied for after it started (sudden need)", () => {
    assert.equal(ev("CL", { startHalf: "SECOND_HALF", endHalf: "SECOND_HALF" }).days, 0.5);
    assert.equal(ev("CL", { startDate: "2026-12-14", endDate: "2026-12-14" }).ok, true);
  });

  describe("cannot be clubbed with any other leave", () => {
    const al = (startDate: string, endDate: string, extra: Partial<ExistingLeave> = {}): ExistingLeave => ({
      startDate,
      endDate,
      startHalf: "FULL",
      endHalf: "FULL",
      leaveTypeId: "AL",
      typeName: "Annual Leave",
      allowClubbing: true,
      days: 1,
      ...extra,
    });

    it("rejects CL right after leave with only a weekend (2nd Saturday + Sunday) between", () => {
      const r = ev("CL", { startDate: "2026-12-14", endDate: "2026-12-14", existing: [al("2026-12-11", "2026-12-11")] });
      assert.equal(r.ok, false);
      assert.match(all(r), /cannot be clubbed with any other leave.*Annual Leave/);
    });

    it("rejects CL when a holiday and a weekend are the only days in between", () => {
      const r = ev("CL", { startDate: "2026-12-28", endDate: "2026-12-28", holidays: new Set(["2026-12-25"]), existing: [al("2026-12-24", "2026-12-24")] });
      assert.equal(r.ok, false);
      assert.match(all(r), /cannot be clubbed/);
    });

    it("allows CL when a working day separates it from the other leave", () => {
      // Friday 25 is a working day here (no holiday), so Thu 24 and Mon 28 are not next to each other.
      const r = ev("CL", { startDate: "2026-12-28", endDate: "2026-12-28", existing: [al("2026-12-24", "2026-12-24")] });
      assert.equal(r.ok, true, all(r));
      // Tuesday separates Monday and Wednesday.
      assert.equal(ev("CL", { startDate: "2026-12-23", endDate: "2026-12-23", existing: [al("2026-12-21", "2026-12-21")] }).ok, true);
    });

    it("treats the 3rd Saturday as a working day, so it separates Friday from Monday", () => {
      const r = ev("CL", { startDate: "2026-12-21", endDate: "2026-12-21", existing: [al("2026-12-17", "2026-12-17")] });
      assert.equal(r.ok, true, all(r)); // Fri 18 and Sat 19 (3rd Saturday) are working days between Thu 17 and Mon 21
      const adjacent = ev("CL", { startDate: "2026-12-21", endDate: "2026-12-21", existing: [al("2026-12-18", "2026-12-18")] });
      assert.equal(adjacent.ok, true, all(adjacent)); // Sat 19 is a working day between Fri 18 and Mon 21
    });

    it("rejects CL on the day before or after leave (no gap at all)", () => {
      assert.equal(ev("CL", { startDate: "2026-12-22", endDate: "2026-12-22", existing: [al("2026-12-21", "2026-12-21")] }).ok, false);
      assert.equal(ev("CL", { startDate: "2026-12-22", endDate: "2026-12-22", existing: [al("2026-12-23", "2026-12-24")] }).ok, false);
    });

    it("rejects a morning CL and an afternoon AL on the same day", () => {
      const r = ev("CL", { startDate: "2026-12-22", endDate: "2026-12-22", startHalf: "FIRST_HALF", endHalf: "FIRST_HALF", existing: [al("2026-12-22", "2026-12-22", { startHalf: "SECOND_HALF", endHalf: "SECOND_HALF" })] });
      assert.equal(r.ok, false);
      assert.match(all(r), /cannot be clubbed/);
      assert.doesNotMatch(all(r), /overlaps/);
    });

    it("also stops AL being put next to an existing CL", () => {
      const cl = al("2026-12-22", "2026-12-22", { leaveTypeId: "CL", typeName: "Casual Leave", allowClubbing: false });
      const r = ev("AL", { startDate: "2026-12-23", endDate: "2026-12-23", existing: [cl] });
      assert.equal(r.ok, false);
      assert.match(all(r), /Casual Leave cannot be clubbed with any other leave/);
    });

    it("lets HR waive it with a reason", () => {
      const r = ev("CL", { startDate: "2026-12-22", endDate: "2026-12-22", existing: [al("2026-12-21", "2026-12-21")], override: { reason: "Approved by Head-HR" } });
      assert.equal(r.ok, true, all(r));
      assert.equal(r.waived.length, 1);
    });

    it("keeps a chain of separate CL requests within 3 days in a row", () => {
      const cl = (d: string): ExistingLeave => ({ startDate: d, endDate: d, startHalf: "FULL", endHalf: "FULL", leaveTypeId: "CL", typeName: "Casual Leave", allowClubbing: false, days: 1 });
      const existing = [cl("2026-12-21"), cl("2026-12-22")];
      assert.equal(ev("CL", { startDate: "2026-12-23", endDate: "2026-12-23", existing }).ok, true);
      const r = ev("CL", { startDate: "2026-12-23", endDate: "2026-12-24", existing });
      assert.equal(r.ok, false);
      assert.match(all(r), /at most 3 days in a row/);
    });
  });

  it("isAdjacentLeave knows the gaps exactly", () => {
    const off = (iso: string) => isWeeklyOff(iso) || iso === "2026-12-25";
    assert.equal(isAdjacentLeave({ startDate: "2026-12-28", endDate: "2026-12-28" }, { startDate: "2026-12-24", endDate: "2026-12-24" }, off), true);
    assert.equal(isAdjacentLeave({ startDate: "2026-12-28", endDate: "2026-12-28" }, { startDate: "2026-12-23", endDate: "2026-12-23" }, off), false);
    assert.equal(isAdjacentLeave({ startDate: "2026-12-24", endDate: "2026-12-24" }, { startDate: "2026-12-28", endDate: "2026-12-29" }, off), true);
    assert.equal(isAdjacentLeave({ startDate: "2026-12-21", endDate: "2026-12-23" }, { startDate: "2026-12-23", endDate: "2026-12-24" }, off), true);
  });
});

describe("Marriage Leave (MRG)", () => {
  it("is 3 days, needs the invitation-card declaration, and is once in a career", () => {
    const base = { startDate: "2026-12-21", endDate: "2026-12-23" };
    const noProof = ev("MRG", base);
    assert.equal(noProof.ok, false);
    assert.match(all(noProof), /invitation card/);
    const ok = ev("MRG", { ...base, details: { proofDeclared: true } });
    assert.equal(ok.ok, true, all(ok));
    assert.equal(ok.days, 3);
    const four = ev("MRG", { startDate: "2026-12-21", endDate: "2026-12-24", details: { proofDeclared: true } });
    assert.equal(four.ok, false);
    assert.match(all(four), /gives 3 days for each event/);
    const twice = ev("MRG", { ...base, details: { proofDeclared: true }, history: [{ eventKey: null, days: 3 }] });
    assert.equal(twice.ok, false);
    assert.match(all(twice), /only once in an employee's career/);
  });

  it("does not use a yearly balance", () => {
    const r = ev("MRG", { startDate: "2026-12-21", endDate: "2026-12-22", details: { proofDeclared: true }, balances: {} });
    assert.equal(r.ok, true, all(r));
  });

  it("may be requested after a rejected or cancelled one (only pending and approved count)", () => {
    const r = ev("MRG", { startDate: "2026-12-21", endDate: "2026-12-22", details: { proofDeclared: true }, history: [] });
    assert.equal(r.ok, true, all(r));
  });
});

describe("Paternity / Adoption Leave (PAT)", () => {
  const base = { startDate: "2026-12-21", endDate: "2026-12-23", employee: MAN };

  it("is for men, needs the event date, 3 days", () => {
    assert.equal(ev("PAT", { ...base, details: { eventDate: "2026-12-14" } }).ok, true);
    assert.match(all(ev("PAT", base)), /date of the event/);
    assert.match(all(ev("PAT", { ...base, employee: WOMAN, details: { eventDate: "2026-12-14" } })), /not available for your employee record/);
    assert.match(all(ev("PAT", { startDate: "2026-12-21", endDate: "2026-12-24", details: { eventDate: "2026-12-14" } })), /3 days for each event/);
  });

  it("has to start within 60 days of the event", () => {
    assert.equal(ev("PAT", { ...base, details: { eventDate: "2026-10-22" } }).ok, true); // 60 days
    const late = ev("PAT", { ...base, details: { eventDate: "2026-10-21" } }); // 61 days
    assert.equal(late.ok, false);
    assert.match(all(late), /within 60 days of the event/);
    assert.match(all(ev("PAT", { ...base, details: { eventDate: "2026-12-22" } })), /cannot start before the event date/);
  });

  it("is limited to 2 children (two different events)", () => {
    const history = [
      { eventKey: "2022-05-01", days: 3 },
      { eventKey: "2024-02-10", days: 3 },
    ];
    const third = ev("PAT", { ...base, details: { eventDate: "2026-12-14" }, history });
    assert.equal(third.ok, false);
    assert.match(all(third), /at most 2 times|only 2 times/);
    // a request for the same child (same event date) is not a third child
    const same = ev("PAT", { startDate: "2026-12-21", endDate: "2026-12-21", details: { eventDate: "2026-12-14" }, history: [...history.slice(0, 1), { eventKey: "2026-12-14", days: 2 }] });
    assert.equal(same.ok, true, all(same));
    // ... but the 3 days of that one event are shared
    const tooMany = ev("PAT", { startDate: "2026-12-21", endDate: "2026-12-22", details: { eventDate: "2026-12-14" }, history: [{ eventKey: "2026-12-14", days: 2 }] });
    assert.equal(tooMany.ok, false);
    assert.match(all(tooMany), /already requested 2 days for this one/);
  });
});

describe("Maternity leaves", () => {
  it("MAT: 26 weeks (182 days) inclusive of weekly offs and holidays", () => {
    const r = ev("MAT", { employee: WOMAN, startDate: "2026-12-21", endDate: "2027-06-20", details: { expectedDeliveryDate: "2027-02-01" } });
    assert.equal(r.ok, true, all(r));
    assert.equal(r.days, 182);
    assert.deepEqual(r.byYear, { "2026": 11, "2027": 171 });
    const over = ev("MAT", { employee: WOMAN, startDate: "2026-12-21", endDate: "2027-06-21", details: { expectedDeliveryDate: "2027-02-01" } });
    assert.equal(over.ok, false);
    assert.match(all(over), /gives 182 days for each event/);
    assert.match(r.warnings.join(" "), /Weekly offs and holidays inside this leave are counted/);
  });

  it("MAT: at most 8 weeks (56 days) before the expected delivery date", () => {
    const edd = "2027-02-01";
    assert.equal(ev("MAT", { employee: WOMAN, startDate: "2026-12-07", endDate: "2026-12-20", startHalf: "FULL", details: { expectedDeliveryDate: edd }, existing: [] }).errors.some((e) => /at most 8 weeks/.test(e)), false);
    const early = ev("MAT", { employee: WOMAN, startDate: "2026-12-20", endDate: "2027-01-10", details: { expectedDeliveryDate: "2027-02-20" } }); // earliest start 2026-12-26
    assert.equal(early.ok, false);
    assert.match(all(early), /at most 8 weeks \(56 days\) before the expected delivery date, so the earliest start is 26 Dec 2026/);
  });

  it("MAT: needs the expected delivery date, and is for women only", () => {
    assert.match(all(ev("MAT", { employee: WOMAN, startDate: "2026-12-21", endDate: "2027-01-10" })), /expected delivery date/);
    assert.match(all(ev("MAT", { employee: MAN, startDate: "2026-12-21", endDate: "2027-01-10", details: { expectedDeliveryDate: "2027-02-01" } })), /not available for your employee record/);
  });

  it("MAT: the entitlement is shared by all requests for the same delivery", () => {
    const first = ev("MAT", { employee: WOMAN, startDate: "2026-12-21", endDate: "2027-03-31", details: { expectedDeliveryDate: "2027-02-01" } });
    assert.equal(first.ok, true, all(first));
    const second = ev("MAT", { employee: WOMAN, startDate: "2027-04-01", endDate: "2027-07-31", details: { expectedDeliveryDate: "2027-02-01" }, history: [{ eventKey: "2027-02-01", days: first.days }] });
    assert.equal(second.ok, false);
  });

  it("Adoption / Commissioning mother: 12 weeks (84 days)", () => {
    assert.equal(ev("MAT-ADO", { employee: WOMAN, startDate: "2026-12-16", endDate: "2027-03-08", details: { eventDate: "2026-12-16" } }).days, 83);
    const ok = ev("MAT-ADO", { employee: WOMAN, startDate: "2026-12-16", endDate: "2027-03-09", details: { eventDate: "2026-12-16" } });
    assert.equal(ok.days, 84);
    assert.equal(ok.ok, true, all(ok));
    assert.equal(ev("MAT-ADO", { employee: WOMAN, startDate: "2026-12-16", endDate: "2027-03-10", details: { eventDate: "2026-12-16" } }).ok, false);
  });

  it("Miscarriage / MTP: 6 weeks (42 days) and Tubectomy: 2 weeks (14 days), counted inclusive", () => {
    assert.equal(ev("MAT-MSC", { employee: WOMAN, startDate: "2026-12-14", endDate: "2027-01-24", details: { eventDate: "2026-12-14" } }).ok, true);
    assert.equal(ev("MAT-MSC", { employee: WOMAN, startDate: "2026-12-14", endDate: "2027-01-25", details: { eventDate: "2026-12-14" } }).ok, false);
    assert.equal(ev("MAT-TUB", { employee: WOMAN, startDate: "2026-12-14", endDate: "2026-12-27", details: { eventDate: "2026-12-14" } }).ok, true);
    assert.equal(ev("MAT-TUB", { employee: WOMAN, startDate: "2026-12-14", endDate: "2026-12-28", details: { eventDate: "2026-12-14" } }).ok, false);
  });

  describe("Critical illness (MAT-CRI): 30 more days, only after maternity leave", () => {
    const base = { employee: WOMAN, startDate: "2027-07-01", endDate: "2027-07-30", details: { expectedDeliveryDate: "2027-02-01" } };
    it("needs an approved maternity leave that has ended (same expected delivery date)", () => {
      const none = ev("MAT-CRI", base);
      assert.equal(none.ok, false);
      assert.match(all(none), /only be taken after your approved .* has ended/);
      const ok = ev("MAT-CRI", { ...base, prerequisite: { typeName: "Maternity Leave", approved: [{ eventKey: "2027-02-01", endDate: "2027-06-21" }] } });
      assert.equal(ok.ok, true, all(ok));
      assert.equal(ok.days, 30);
      assert.equal(ev("MAT-CRI", { ...base, prerequisite: { typeName: "Maternity Leave", approved: [{ eventKey: "2027-02-01", endDate: "2027-07-10" }] } }).ok, false);
      assert.equal(ev("MAT-CRI", { ...base, prerequisite: { typeName: "Maternity Leave", approved: [{ eventKey: "2026-11-01", endDate: "2027-05-01" }] } }).ok, false);
    });

    it("is limited to 30 days", () => {
      const r = ev("MAT-CRI", { ...base, endDate: "2027-07-31", prerequisite: { typeName: "Maternity Leave", approved: [{ eventKey: "2027-02-01", endDate: "2027-06-21" }] } });
      assert.equal(r.ok, false);
      assert.match(all(r), /gives 30 days for each event/);
    });

    it("derives the prerequisite from the employee's approved requests", () => {
      const facts: RequestFact[] = [
        { leaveTypeId: "MAT", typeCode: "MAT", typeName: "Maternity Leave", allowClubbing: true, startDate: "2026-12-21", endDate: "2027-06-21", startHalf: "FULL", endHalf: "FULL", days: 182, status: "APPROVED", eventKey: "2027-02-01" },
        { leaveTypeId: "MAT", typeCode: "MAT", typeName: "Maternity Leave", allowClubbing: true, startDate: "2028-01-01", endDate: "2028-02-01", startHalf: "FULL", endHalf: "FULL", days: 30, status: "PENDING", eventKey: "2028-03-01" },
      ];
      const ctx = deriveEvaluationContext({ id: "MAT-CRI", prerequisiteTypeCode: "MAT" }, facts);
      assert.deepEqual(ctx.prerequisite, { typeName: "Maternity Leave", approved: [{ eventKey: "2027-02-01", endDate: "2027-06-21" }] });
      assert.equal(ctx.existing.length, 2);
      assert.deepEqual(ctx.history, []);
      assert.equal(deriveEvaluationContext({ id: "MAT" }, facts).history.length, 2);
    });
  });
});

describe("Special Leave (SPL)", () => {
  it("is 1 full day a year, upfront, no half days", () => {
    assert.equal(ev("SPL", { balances: { "2026": { balance: 1, pending: 0 } } }).ok, true);
    assert.match(all(ev("SPL", { startHalf: "FIRST_HALF", endHalf: "FIRST_HALF", balances: { "2026": { balance: 1, pending: 0 } } })), /does not allow half days/);
    assert.match(all(ev("SPL", { balances: { "2026": { balance: 0, pending: 0 } } })), /no Special Leave left/);
  });
});

describe("Bereavement Leave (BRV)", () => {
  const base = { startDate: "2026-12-15", endDate: "2026-12-17", details: { eventDate: "2026-12-14", relationship: "MOTHER_IN_LAW" } };

  it("is 3 full days per event, for immediate family, and may be applied for afterwards", () => {
    const r = ev("BRV", base);
    assert.equal(r.ok, true, all(r));
    assert.equal(ev("BRV", { ...base, startDate: "2026-12-15", endDate: "2026-12-18" }).ok, false);
  });

  it("needs a valid relationship", () => {
    assert.match(all(ev("BRV", { ...base, details: { eventDate: "2026-12-14" } })), /relationship/);
    assert.match(all(ev("BRV", { ...base, details: { eventDate: "2026-12-14", relationship: "UNCLE" } })), /relationship/);
    for (const rel of ["FATHER", "FATHER_IN_LAW", "MOTHER", "MOTHER_IN_LAW", "SPOUSE", "CHILD"]) assert.equal(ev("BRV", { ...base, details: { eventDate: "2026-12-14", relationship: rel } }).ok, true, rel);
  });

  it("needs the date of the death and cannot start before it", () => {
    assert.match(all(ev("BRV", { ...base, details: { relationship: "SPOUSE" } })), /date of the event/);
    assert.match(all(ev("BRV", { startDate: "2026-12-15", endDate: "2026-12-15", details: { eventDate: "2026-12-16", relationship: "SPOUSE" } })), /cannot start before the event date/);
  });

  it("does not use a yearly balance and each death is a separate event", () => {
    const first = ev("BRV", { ...base, balances: {}, history: [{ eventKey: "2026-03-01", days: 3 }] });
    assert.equal(first.ok, true, all(first));
  });
});

describe("Leave Without Pay (LOP)", () => {
  it("has no balance check and can be taken any time", () => {
    const r = ev("LOP", { balances: {}, startDate: "2026-12-21", endDate: "2026-12-31" });
    assert.equal(r.ok, true, all(r));
    assert.ok(r.days > 5);
    assert.match(r.warnings.join(" "), /below zero/);
  });
});

describe("Interns", () => {
  const intern: EmployeeFacts = { ...MAN, employmentType: "INTERN" };

  it("Intern Leave is for interns only, 1 per month, with half days", () => {
    assert.equal(ev("INT", { employee: intern, balances: { "2026": { balance: 3, pending: 0 } } }).ok, true);
    const full = ev("INT", { employee: MAN, balances: { "2026": { balance: 3, pending: 0 } } });
    assert.equal(full.ok, false);
    assert.match(all(full), /not available for your employment type/);
  });

  it("Intern Leave is a monthly type of 1.0 day with no ceiling", () => {
    const t = rulesOf("INT");
    assert.equal(t.accrualMode, "MONTHLY");
    assert.equal(t.accrualPerMonth, 1);
    assert.equal(t.maxAccumulation, null);
    assert.ok((t.carryForwardLimit ?? 0) >= 365);
  });

  it("interns cannot use Casual or Special leave either, but can take LOP", () => {
    assert.equal(ev("CL", { employee: intern }).ok, false);
    assert.equal(ev("SPL", { employee: intern }).ok, false);
    assert.equal(ev("LOP", { employee: intern, balances: {} }).ok, true);
  });
});

describe("policy configuration", () => {
  it("matches the policy numbers", () => {
    const t = (code: string) => POLICY_LEAVE_TYPES.find((x) => x.code === code)!;
    assert.deepEqual([t("AL").annualQuota, t("AL").accrualPerMonth, t("AL").carryForwardLimit, t("AL").maxAccumulation, t("AL").advanceDaysAllowed, t("AL").accrualMode], [15, 1.25, 5, 20, 5, "MONTHLY"]);
    assert.deepEqual([t("CL").annualQuota, t("CL").carryForwardLimit, t("CL").maxConsecutiveDays, t("CL").allowClubbing, t("CL").accrualMode], [8, 0, 3, false, "UPFRONT"]);
    assert.deepEqual([t("MRG").entitlementDaysPerEvent, t("MRG").lifetimeLimitCount, t("PAT").entitlementDaysPerEvent, t("PAT").lifetimeLimitCount, t("PAT").validWithinDaysOfEvent], [3, 1, 3, 2, 60]);
    assert.deepEqual([t("MAT").entitlementDaysPerEvent, t("MAT-ADO").entitlementDaysPerEvent, t("MAT-MSC").entitlementDaysPerEvent, t("MAT-TUB").entitlementDaysPerEvent, t("MAT-CRI").entitlementDaysPerEvent], [182, 84, 42, 14, 30]);
    assert.equal(t("MAT").earliestStartDaysBeforeEvent, 56);
    assert.deepEqual([t("SPL").annualQuota, t("SPL").carryForwardLimit, t("BRV").entitlementDaysPerEvent, t("BRV").allowBackdated], [1, 0, 3, true]);
    assert.deepEqual([t("LOP").isPaid, t("LOP").allowNegativeBalance, t("INT").accrualPerMonth, t("INT").applicableEmploymentTypes], [false, true, 1, ["INTERN"]]);
    assert.equal(t("MAT").applicableGender, "FEMALE");
    assert.equal(t("PAT").applicableGender, "MALE");
  });

  it("keeps AL, CL and the other policy leave off interns", () => {
    for (const code of ["AL", "CL", "MRG", "PAT", "MAT", "SPL", "BRV"]) assert.ok(!POLICY_LEAVE_TYPES.find((t) => t.code === code)!.applicableEmploymentTypes.includes("INTERN"), code);
  });

  it("explains every type in plain English", () => {
    const text = (code: string) => describeTypeRules(rulesOf(code)).join("\n");
    assert.match(text("AL"), /1.25 days at the end of every month/);
    assert.match(text("AL"), /Up to 5 days of unused days carry into the next year/);
    assert.match(text("AL"), /never go above 20 days/);
    assert.match(text("AL"), /5 days in advance/);
    assert.match(text("AL"), /notice period/);
    assert.match(text("CL"), /8 days are given on 1 January/);
    assert.match(text("CL"), /Cannot be combined with any other leave/);
    assert.match(text("CL"), /At most 3 days in a row/);
    assert.match(text("MRG"), /only once in your career/);
    assert.match(text("PAT"), /within 60 days of the event/);
    assert.match(text("MAT"), /8 weeks before the expected delivery date/);
    assert.match(text("MAT"), /Weekly offs and holidays inside the leave are counted/);
    assert.match(text("INT"), /interns only/);
    assert.match(text("LOP"), /Unpaid leave/);
  });
});

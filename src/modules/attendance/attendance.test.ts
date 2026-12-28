import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canViewTeamAttendance,
  classifyDay,
  computeWorkedMinutes,
  cycleContaining,
  cyclesBackFrom,
  formatMinutes,
  leaveDaysFromDeficitMinutes,
  listDatesInclusive,
  nextAllowedPunch,
  parseCycleKey,
  validatePunchTransition,
} from "./rules";
import { adminPunchSchema, cycleSettleSchema, selfPunchSchema } from "./schema";

describe("attendance cycles", () => {
  it("places a date in the 25th–24th cycle", () => {
    const mid = cycleContaining("2026-12-10");
    assert.equal(mid.start, "2026-11-25");
    assert.equal(mid.end, "2026-12-24");
    assert.equal(mid.key, "2026-11-25_2026-12-24");

    const onStart = cycleContaining("2026-11-25");
    assert.equal(onStart.start, "2026-11-25");
    assert.equal(onStart.end, "2026-12-24");

    const afterEnd = cycleContaining("2026-12-25");
    assert.equal(afterEnd.start, "2026-12-25");
    assert.equal(afterEnd.end, "2027-01-24");
  });

  it("walks cycles backwards", () => {
    const list = cyclesBackFrom("2026-12-18", 3);
    assert.equal(list.length, 3);
    assert.equal(list[0]!.key, "2026-11-25_2026-12-24");
    assert.equal(list[1]!.key, "2026-10-25_2026-11-24");
  });

  it("parses cycle keys", () => {
    assert.equal(parseCycleKey("2026-11-25_2026-12-24")?.start, "2026-11-25");
    assert.equal(parseCycleKey("nope"), null);
  });
});

describe("worked minutes", () => {
  it("pairs check-in and check-out and subtracts breaks", () => {
    const t0 = new Date("2026-12-18T04:30:00Z"); // 10:00 IST
    const t1 = new Date("2026-12-18T07:00:00Z"); // 12:30 break start
    const t2 = new Date("2026-12-18T07:45:00Z"); // 13:15 break end
    const t3 = new Date("2026-12-18T12:30:00Z"); // 18:00 check out
    const result = computeWorkedMinutes(
      [
        { kind: "CHECK_IN", punchedAt: t0 },
        { kind: "BREAK_START", punchedAt: t1 },
        { kind: "BREAK_END", punchedAt: t2 },
        { kind: "CHECK_OUT", punchedAt: t3 },
      ],
      t3,
      true,
    );
    // 8h gross − 45m break = 7h 15m = 435
    assert.equal(result.workedMinutes, 435);
    assert.equal(result.breakMinutes, 45);
    assert.equal(result.checkedIn, false);
    assert.equal(result.onBreak, false);
  });

  it("counts an open check-in until now", () => {
    const checkIn = new Date("2026-12-18T04:30:00Z");
    const now = new Date("2026-12-18T06:30:00Z");
    const result = computeWorkedMinutes([{ kind: "CHECK_IN", punchedAt: checkIn }], now, true);
    assert.equal(result.workedMinutes, 120);
    assert.equal(result.checkedIn, true);
  });
});

describe("day classification", () => {
  it("prefers leave, holiday and weekly off over punches", () => {
    assert.equal(
      classifyDay({
        date: "2026-12-18",
        isWeeklyOff: false,
        isHoliday: false,
        onApprovedLeave: true,
        scheduleKind: "STANDARD",
        workedMinutes: 480,
        checkedIn: true,
        checkedOut: true,
        dayIsToday: false,
      }).status,
      "ON_LEAVE",
    );
    assert.equal(
      classifyDay({
        date: "2026-12-20",
        isWeeklyOff: true,
        isHoliday: false,
        onApprovedLeave: false,
        scheduleKind: "STANDARD",
        workedMinutes: 0,
        checkedIn: false,
        checkedOut: false,
        dayIsToday: false,
      }).status,
      "WEEKLY_OFF",
    );
  });

  it("marks rotational short days and absences with leave charges", () => {
    const half = classifyDay({
      date: "2026-12-17",
      isWeeklyOff: false,
      isHoliday: false,
      onApprovedLeave: false,
      scheduleKind: "ROTATIONAL",
      workedMinutes: 300,
      checkedIn: true,
      checkedOut: true,
      dayIsToday: false,
    });
    assert.equal(half.status, "HALF_DAY");
    assert.equal(half.dayLeaveCharge, 0.5);

    const absent = classifyDay({
      date: "2026-12-17",
      isWeeklyOff: false,
      isHoliday: false,
      onApprovedLeave: false,
      scheduleKind: "ROTATIONAL",
      workedMinutes: 0,
      checkedIn: false,
      checkedOut: false,
      dayIsToday: false,
    });
    assert.equal(absent.status, "ABSENT");
    assert.equal(absent.dayLeaveCharge, 1);
  });

  it("closes today after check-out even when the visit is under a minute", () => {
    const done = classifyDay({
      date: "2026-12-23",
      isWeeklyOff: false,
      isHoliday: false,
      onApprovedLeave: false,
      scheduleKind: "STANDARD",
      workedMinutes: 0,
      checkedIn: false,
      checkedOut: true,
      dayIsToday: true,
    });
    assert.equal(done.status, "HALF_DAY");
  });

  it("keeps today open when still checked in", () => {
    const open = classifyDay({
      date: "2026-12-18",
      isWeeklyOff: false,
      isHoliday: false,
      onApprovedLeave: false,
      scheduleKind: "STANDARD",
      workedMinutes: 60,
      checkedIn: true,
      checkedOut: false,
      dayIsToday: true,
    });
    assert.equal(open.status, "OPEN");
  });
});

describe("deficit to Annual Leave", () => {
  it("converts 8h and 4h blocks, ignoring remainders under 4h", () => {
    assert.equal(leaveDaysFromDeficitMinutes(0), 0);
    assert.equal(leaveDaysFromDeficitMinutes(239), 0);
    assert.equal(leaveDaysFromDeficitMinutes(240), 0.5);
    assert.equal(leaveDaysFromDeficitMinutes(480), 1);
    assert.equal(leaveDaysFromDeficitMinutes(720), 1.5);
    assert.equal(leaveDaysFromDeficitMinutes(500), 1);
  });
});

describe("punch transitions", () => {
  it("validates the allowed sequence", () => {
    assert.equal(validatePunchTransition({ checkedIn: false, onBreak: false, checkedOut: false }, "CHECK_IN"), null);
    assert.match(validatePunchTransition({ checkedIn: false, onBreak: false, checkedOut: false }, "CHECK_OUT") ?? "", /Check in/);
    assert.equal(validatePunchTransition({ checkedIn: true, onBreak: false, checkedOut: false }, "BREAK_START"), null);
    assert.match(validatePunchTransition({ checkedIn: true, onBreak: true, checkedOut: false }, "CHECK_OUT") ?? "", /break/);
    assert.deepEqual(nextAllowedPunch(null, false, false), ["CHECK_IN"]);
  });
});

describe("helpers", () => {
  it("formats minutes and lists dates", () => {
    assert.equal(formatMinutes(0), "0m");
    assert.equal(formatMinutes(60), "1h");
    assert.equal(formatMinutes(90), "1h 30m");
    assert.deepEqual(listDatesInclusive("2026-12-30", "2027-01-02"), ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});

describe("attendance schemas", () => {
  it("accepts a self punch and rejects a thin admin note", () => {
    assert.equal(selfPunchSchema.safeParse({ kind: "CHECK_IN" }).success, true);
    assert.equal(adminPunchSchema.safeParse({ employeeId: "not-a-uuid", kind: "CHECK_IN", note: "fix" }).success, false);
    assert.equal(cycleSettleSchema.safeParse({ employeeId: "11111111-1111-4111-8111-111111111111", cycleKey: "2026-11-25_2026-12-24" }).success, true);
  });
});

describe("team attendance access", () => {
  it("opens team attendance to HR and Reporting Managers only", () => {
    for (const role of ["SUPER_ADMIN", "HR", "REPORTING_MANAGER"]) assert.equal(canViewTeamAttendance(role), true);
    for (const role of ["STAFF", "FINANCE", "ADMIN", "IT_ADMIN"]) assert.equal(canViewTeamAttendance(role), false);
  });
});

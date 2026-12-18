import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasWfhFilters, parseWfhFilters, wfhListHref } from "./filters";
import { applyWfhSchema } from "./schema";
import { checkCancel, evaluateWfhRequest, isWeeklyOff, workingDatesInRange } from "./rules";

const employee = { dateOfJoining: "2024-04-01", dateOfLeaving: null, status: "ACTIVE" as const };

describe("work-from-home rules", () => {
  it("uses the shared weekly-off rule: Sunday and the 2nd and 4th Saturday", () => {
    assert.equal(isWeeklyOff("2026-12-13"), true); // Sunday
    assert.equal(isWeeklyOff("2026-12-12"), true); // 2nd Saturday
    assert.equal(isWeeklyOff("2026-12-05"), false); // 1st Saturday
  });

  it("counts only working days and skips a holiday", () => {
    // Fri 18 Dec 2026 to Mon 21 Dec 2026: Sunday 20 is off.
    const days = workingDatesInRange("2026-12-18", "2026-12-21", new Set(["2026-12-18"]));
    assert.deepEqual(days, ["2026-12-19", "2026-12-21"]);
  });

  it("accepts a future working-day range with a reason", () => {
    const result = evaluateWfhRequest({
      today: "2026-12-18",
      employee,
      startDate: "2026-12-21",
      endDate: "2026-12-22",
      reason: "Home repair visit",
      holidays: new Set(),
      existing: [],
    });
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.days, 2);
  });

  it("refuses a past start, a holiday-only range, and an overlapping leave", () => {
    const past = evaluateWfhRequest({
      today: "2026-12-18",
      employee,
      startDate: "2026-12-17",
      endDate: "2026-12-17",
      reason: "Yesterday",
      holidays: new Set(),
      existing: [],
    });
    assert.equal(past.ok, false);

    const holidayOnly = evaluateWfhRequest({
      today: "2026-12-18",
      employee,
      startDate: "2026-12-20",
      endDate: "2026-12-20",
      reason: "Sunday",
      holidays: new Set(),
      existing: [],
    });
    assert.equal(holidayOnly.ok, false);

    const overlap = evaluateWfhRequest({
      today: "2026-12-18",
      employee,
      startDate: "2026-12-21",
      endDate: "2026-12-22",
      reason: "Clash",
      holidays: new Set(),
      existing: [{ startDate: "2026-12-22", endDate: "2026-12-22", status: "APPROVED", label: "Casual Leave leave" }],
    });
    assert.equal(overlap.ok, false);
  });

  it("lets the owner cancel pending work from home, and blocks staff after it has started", () => {
    assert.equal(checkCancel({ status: "PENDING", startDate: "2026-12-21", today: "2026-12-18", actorIsOwner: true, actorRole: "STAFF", reason: "" }).ok, true);
    const started = checkCancel({ status: "APPROVED", startDate: "2026-12-18", today: "2026-12-18", actorIsOwner: true, actorRole: "STAFF", reason: "" });
    assert.equal(started.ok, false);
    assert.equal(checkCancel({ status: "APPROVED", startDate: "2026-12-21", today: "2026-12-18", actorIsOwner: true, actorRole: "STAFF", reason: "" }).ok, true);
  });
});

describe("work-from-home input", () => {
  it("rejects a bad date and accepts a normal request", () => {
    assert.equal(applyWfhSchema.safeParse({ startDate: "nope", endDate: "2026-12-21", reason: "Home" }).success, false);
    assert.equal(applyWfhSchema.safeParse({ startDate: "2026-12-21", endDate: "2026-12-21", reason: "Home repair" }).success, true);
  });

  it("parses list filters safely", () => {
    const filters = parseWfhFilters({ status: "PENDING", q: "  asha  ", from: "nope", page: "2" });
    assert.equal(filters.status, "PENDING");
    assert.equal(filters.q, "asha");
    assert.equal(filters.from, "");
    assert.equal(filters.page, 2);
    assert.equal(hasWfhFilters(filters), true);
    assert.equal(wfhListHref(filters, 1), "/modules/wfh/requests?status=PENDING&q=asha");
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkCancel,
  checkDateAllowed,
  formatPunchList,
  istDateAndTime,
  istHhmm,
  validateRequestedPunches,
} from "./rules";

describe("istDateAndTime", () => {
  it("builds an IST instant for a calendar day", () => {
    const d = istDateAndTime("2026-12-18", "10:05");
    assert.ok(d);
    assert.equal(istHhmm(d!), "10:05");
    assert.equal(d!.toISOString(), "2026-12-18T04:35:00.000Z");
  });

  it("rejects bad times", () => {
    assert.equal(istDateAndTime("2026-12-18", "25:00"), null);
    assert.equal(istDateAndTime("nope", "10:00"), null);
  });
});

describe("validateRequestedPunches", () => {
  it("accepts a normal check-in then check-out on an empty day", () => {
    const inAt = istDateAndTime("2026-12-18", "10:00")!;
    const outAt = istDateAndTime("2026-12-18", "18:00")!;
    assert.equal(
      validateRequestedPunches([], [
        { kind: "CHECK_IN", punchedAt: inAt },
        { kind: "CHECK_OUT", punchedAt: outAt },
      ], "2026-12-18"),
      null,
    );
  });

  it("rejects check-out without check-in", () => {
    const outAt = istDateAndTime("2026-12-18", "18:00")!;
    const err = validateRequestedPunches([], [{ kind: "CHECK_OUT", punchedAt: outAt }], "2026-12-18");
    assert.match(err ?? "", /Check out/i);
  });

  it("allows a missing check-out after an existing check-in", () => {
    const existingIn = istDateAndTime("2026-12-18", "10:00")!;
    const outAt = istDateAndTime("2026-12-18", "18:05")!;
    assert.equal(
      validateRequestedPunches([{ kind: "CHECK_IN", punchedAt: existingIn }], [{ kind: "CHECK_OUT", punchedAt: outAt }], "2026-12-18"),
      null,
    );
  });

  it("rejects punches on the wrong calendar day", () => {
    const at = istDateAndTime("2026-12-17", "10:00")!;
    const err = validateRequestedPunches([], [{ kind: "CHECK_IN", punchedAt: at }], "2026-12-18");
    assert.match(err ?? "", /2026-12-18/);
  });

  it("rejects out-of-order times", () => {
    const a = istDateAndTime("2026-12-18", "18:00")!;
    const b = istDateAndTime("2026-12-18", "10:00")!;
    const err = validateRequestedPunches([], [
      { kind: "CHECK_IN", punchedAt: a },
      { kind: "CHECK_OUT", punchedAt: b },
    ], "2026-12-18");
    assert.match(err ?? "", /time order/i);
  });
});

describe("checkDateAllowed", () => {
  it("blocks future days", () => {
    assert.match(checkDateAllowed({ date: "2026-12-19", today: "2026-12-18", actorCanManage: false }) ?? "", /future/i);
  });

  it("blocks staff beyond 30 days", () => {
    assert.match(checkDateAllowed({ date: "2026-11-01", today: "2026-12-18", actorCanManage: false }) ?? "", /30 days/i);
    assert.equal(checkDateAllowed({ date: "2026-11-01", today: "2026-12-18", actorCanManage: true }), null);
  });
});

describe("checkCancel", () => {
  it("allows owner or HR to cancel pending", () => {
    assert.equal(checkCancel({ status: "PENDING", actorIsOwner: true, actorRole: "STAFF" }).ok, true);
    assert.equal(checkCancel({ status: "PENDING", actorIsOwner: false, actorRole: "HR" }).ok, true);
    assert.equal(checkCancel({ status: "PENDING", actorIsOwner: false, actorRole: "STAFF" }).ok, false);
    assert.equal(checkCancel({ status: "APPROVED", actorIsOwner: true, actorRole: "STAFF" }).ok, false);
  });
});

describe("formatPunchList", () => {
  it("joins labels", () => {
    const a = istDateAndTime("2026-12-18", "10:00")!;
    const b = istDateAndTime("2026-12-18", "18:00")!;
    assert.match(formatPunchList([{ kind: "CHECK_IN", punchedAt: a }, { kind: "CHECK_OUT", punchedAt: b }]), /Check in 10:00/);
  });
});

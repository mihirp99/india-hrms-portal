import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { categoryPrefixes, istDayRange, parseAuditFilters } from "./filters";

describe("parseAuditFilters", () => {
  it("cleans the URL values", () => {
    const f = parseAuditFilters({ category: "denied", user: "  asha ", from: "2026-12-01", to: "2026-12-31", page: "3" });
    assert.deepEqual(f, { category: "denied", user: "asha", from: "2026-12-01", to: "2026-12-31", page: 3 });
  });

  it("ignores unknown or malformed values", () => {
    const f = parseAuditFilters({ category: "hack", from: "yesterday", to: "2026-13-45", page: "-2" });
    assert.deepEqual(f, { category: "", user: "", from: "", to: "", page: 1 });
  });
});

describe("istDayRange", () => {
  it("starts at midnight IST and ends after the whole last day", () => {
    const r = istDayRange("2026-12-16", "2026-12-16");
    assert.equal(r.gte?.toISOString(), "2026-12-15T18:30:00.000Z");
    assert.equal(r.lt?.toISOString(), "2026-12-16T18:30:00.000Z");
  });

  it("allows open-ended ranges", () => {
    assert.deepEqual(istDayRange("", ""), {});
    assert.ok(istDayRange("2026-12-16", "").gte);
    assert.equal(istDayRange("2026-12-16", "").lt, undefined);
  });
});

describe("categoryPrefixes", () => {
  it("maps a category to action prefixes", () => {
    assert.deepEqual(categoryPrefixes("denied"), ["access.denied"]);
    assert.deepEqual(categoryPrefixes("approvals"), ["approval."]);
    assert.deepEqual(categoryPrefixes("email"), ["email."]);
    assert.deepEqual(categoryPrefixes("employees"), ["employee."]);
    assert.deepEqual(categoryPrefixes("org"), ["org."]);
    assert.deepEqual(categoryPrefixes(""), []);
  });
});

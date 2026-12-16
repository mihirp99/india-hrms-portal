import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { approvalsHref, parseApprovalFilters } from "./filters";

describe("parseApprovalFilters", () => {
  it("defaults to the To approve tab", () => {
    assert.deepEqual(parseApprovalFilters({}, { canViewAll: false }), { tab: "todo", status: "", type: "", q: "", page: 1 });
  });
  it("cleans and keeps valid values", () => {
    const f = parseApprovalFilters({ tab: "all", status: "REJECTED", type: " Leave ", q: "  asha ", page: "4" }, { canViewAll: true });
    assert.deepEqual(f, { tab: "all", status: "REJECTED", type: "leave", q: "asha", page: 4 });
  });
  it("never opens the All requests tab for people who may not see it", () => {
    assert.equal(parseApprovalFilters({ tab: "all" }, { canViewAll: false }).tab, "todo");
  });
  it("ignores malformed values", () => {
    const f = parseApprovalFilters({ tab: "x", status: "DROP TABLE", type: "a b;c", page: "-1" }, { canViewAll: true });
    assert.deepEqual(f, { tab: "todo", status: "", type: "", q: "", page: 1 });
  });
  it("takes the first value when a parameter repeats", () => {
    assert.equal(parseApprovalFilters({ tab: ["mine", "all"] }, { canViewAll: true }).tab, "mine");
  });
});

describe("approvalsHref", () => {
  it("builds links that keep the filters", () => {
    assert.equal(approvalsHref({ tab: "all", status: "PENDING", q: "x y" }, 2), "/modules/approvals?tab=all&status=PENDING&q=x+y&page=2");
    assert.equal(approvalsHref({ tab: "todo" }), "/modules/approvals");
  });
});

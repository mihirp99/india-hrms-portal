import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { employeesHref, hasActiveFilters, parseEmployeeFilters, searchTerms } from "./filters";

const ID = "11111111-1111-4111-8111-111111111111";

describe("parseEmployeeFilters", () => {
  it("returns clean defaults", () => {
    assert.deepEqual(parseEmployeeFilters({}), { q: "", departmentId: "", designationId: "", locationId: "", managerId: "", status: "", page: 1 });
  });

  it("accepts valid values and trims the search text", () => {
    const f = parseEmployeeFilters({ q: "  asha   patel ", department: ID.toUpperCase(), status: "ON_NOTICE", page: "3" });
    assert.equal(f.q, "asha patel");
    assert.equal(f.departmentId, ID);
    assert.equal(f.status, "ON_NOTICE");
    assert.equal(f.page, 3);
  });

  it("ignores junk from the URL", () => {
    const f = parseEmployeeFilters({ department: "' OR 1=1", status: "BANANA", page: "-4", manager: ["x", ID] });
    assert.equal(f.departmentId, "");
    assert.equal(f.status, "");
    assert.equal(f.page, 1);
    assert.equal(f.managerId, "");
    assert.equal(parseEmployeeFilters({ page: "abc" }).page, 1);
  });

  it("caps the search length", () => {
    assert.equal(parseEmployeeFilters({ q: "x".repeat(500) }).q.length, 100);
  });
});

describe("search and links", () => {
  it("splits the search into at most 6 words", () => {
    assert.deepEqual(searchTerms("asha patel"), ["asha", "patel"]);
    assert.deepEqual(searchTerms(""), []);
    assert.equal(searchTerms("a b c d e f g h").length, 6);
  });

  it("builds pagination links that keep the filters", () => {
    const f = parseEmployeeFilters({ q: "asha", status: "ACTIVE", department: ID });
    assert.equal(employeesHref(f, 1), `/modules/employees?q=asha&department=${ID}&status=ACTIVE`);
    assert.equal(employeesHref(f, 2), `/modules/employees?q=asha&department=${ID}&status=ACTIVE&page=2`);
    assert.equal(employeesHref(parseEmployeeFilters({}), 1), "/modules/employees");
  });

  it("knows when filters are active", () => {
    assert.equal(hasActiveFilters(parseEmployeeFilters({})), false);
    assert.equal(hasActiveFilters(parseEmployeeFilters({ q: "x" })), true);
    assert.equal(hasActiveFilters(parseEmployeeFilters({ page: "2" })), false);
  });
});

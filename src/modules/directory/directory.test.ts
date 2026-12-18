import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { directoryHref, hasDirectoryFilters, parseDirectoryFilters, searchTerms } from "./filters";

describe("directory filters", () => {
  it("keeps a safe search and ignores a bad department or page", () => {
    const filters = parseDirectoryFilters({ q: "  asha   shah ", department: "nope", page: "0" });
    assert.equal(filters.q, "asha shah");
    assert.equal(filters.departmentId, "");
    assert.equal(filters.page, 1);
    assert.equal(hasDirectoryFilters(filters), true);
  });

  it("builds a list link and splits search words", () => {
    const departmentId = "11111111-1111-4111-8111-111111111111";
    assert.equal(directoryHref({ q: "asha", departmentId, page: 1 }, 2), `/modules/directory?q=asha&department=${departmentId}&page=2`);
    assert.deepEqual(searchTerms("asha shah extra words that should stop after six terms here"), ["asha", "shah", "extra", "words", "that", "should"]);
  });
});

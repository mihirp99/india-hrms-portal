import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deleteBlockedReason, departmentSchema, designationSchema, locationSchema, masterIdSchema, masterKindSchema, schemaFor } from "./schema";

describe("org master schemas", () => {
  it("normalises names (trim, collapse spaces) and codes (upper case)", () => {
    const d = departmentSchema.parse({ name: "  Human   Resources ", code: " hr " });
    assert.deepEqual(d, { name: "Human Resources", code: "HR" });
    assert.deepEqual(designationSchema.parse({ name: "Senior Engineer", code: "sr-eng" }), { name: "Senior Engineer", code: "SR-ENG" });
  });

  it("rejects bad names and codes with friendly messages", () => {
    assert.match(departmentSchema.safeParse({ name: "A", code: "OK" }).error?.issues[0].message ?? "", /at least 2/);
    assert.match(departmentSchema.safeParse({ name: "x".repeat(81), code: "OK" }).error?.issues[0].message ?? "", /too long/);
    for (const code of ["", "A", "TOO-LONG-CODE", "A B", "ab!", "-AB"]) {
      assert.ok(!departmentSchema.safeParse({ name: "Valid", code }).success, `code "${code}"`);
    }
  });

  it("location address is optional and blank becomes null", () => {
    assert.equal(locationSchema.parse({ name: "Pune Office", address: "  " }).address, null);
    assert.equal(locationSchema.parse({ name: "Pune Office", address: " 1 MG Road " }).address, "1 MG Road");
    assert.ok(!locationSchema.safeParse({ name: "Pune Office", address: "x".repeat(301) }).success);
  });

  it("picks the schema by kind and validates ids", () => {
    assert.equal(schemaFor("department"), departmentSchema);
    assert.equal(schemaFor("location"), locationSchema);
    assert.ok(masterKindSchema.safeParse("department").success);
    assert.ok(!masterKindSchema.safeParse("team").success);
    assert.ok(!masterIdSchema.safeParse("nope").success);
  });
});

describe("deleteBlockedReason", () => {
  it("allows deleting an unused master and explains when it is used", () => {
    assert.equal(deleteBlockedReason("department", 0), null);
    assert.match(deleteBlockedReason("department", 1) ?? "", /used by 1 employee, so/);
    assert.match(deleteBlockedReason("location", 3) ?? "", /location is used by 3 employees/);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeActivity } from "./activity";

describe("describeActivity", () => {
  it("describes updates by field name", () => {
    assert.equal(describeActivity("employee.updated", { changed: ["phone", "departmentId"] }), "Details updated: phone, department.");
    assert.equal(describeActivity("employee.updated", {}), "Details updated.");
    assert.equal(describeActivity("employee.updated", { changed: ["unknownThing"] }), "Details updated: a field.");
  });

  it("describes status and manager changes", () => {
    assert.equal(describeActivity("employee.status_changed", { from: "ACTIVE", to: "EXITED", dateOfLeaving: "2026-12-31" }), "Status changed from Active to Exited (last working day 2026-12-31).");
    assert.equal(describeActivity("employee.manager_changed", { from: "SCI-0001", to: "SCI-0002" }), "Reporting manager set to SCI-0002 (was SCI-0001).");
    assert.equal(describeActivity("employee.manager_changed", { from: "SCI-0001", to: null }), "Reporting manager removed (was SCI-0001).");
  });

  it("names sensitive fields but never values", () => {
    assert.equal(describeActivity("employee.sensitive_viewed", { field: "panNumber" }), "Revealed PAN.");
    assert.equal(describeActivity("employee.sensitive_viewed", { field: "<script>", value: "ABCDE1234F" }), "Revealed a sensitive field.");
    assert.equal(describeActivity("employee.sensitive_updated", { fields: ["panNumber", "bankIfsc"] }), "Sensitive details saved: PAN, Bank IFSC.");
  });

  it("falls back to the action name for unknown actions and bad detail", () => {
    assert.equal(describeActivity("employee.something_new", null), "employee.something_new");
    assert.equal(describeActivity("employee.created", "garbage"), "Employee record created.");
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canEditOwnContact } from "./rules";
import { changedContactFields, contactSchema } from "./schema";

describe("my profile contact rules", () => {
  it("lets active and notice employees edit, and blocks exited employees", () => {
    assert.equal(canEditOwnContact("ACTIVE"), true);
    assert.equal(canEditOwnContact("ON_NOTICE"), true);
    assert.equal(canEditOwnContact("EXITED"), false);
  });

  it("normalises an Indian mobile and rejects a bad one", () => {
    const ok = contactSchema.safeParse({ phone: "98765 43210", personalEmail: "", address: "", emergencyContactName: "", emergencyContactPhone: "" });
    assert.equal(ok.success, true);
    if (ok.success) assert.equal(ok.data.phone, "+919876543210");
    const bad = contactSchema.safeParse({ phone: "12345" });
    assert.equal(bad.success, false);
  });

  it("requires the emergency name and phone together", () => {
    const missingPhone = contactSchema.safeParse({ emergencyContactName: "Ravi Patel" });
    assert.equal(missingPhone.success, false);
    const both = contactSchema.safeParse({ emergencyContactName: "Ravi Patel", emergencyContactPhone: "9876543210" });
    assert.equal(both.success, true);
  });

  it("reports only the contact fields that changed", () => {
    const changed = changedContactFields(
      { personalEmail: null, phone: "+919876543210", address: "Pune", emergencyContactName: null, emergencyContactPhone: null },
      { phone: "+919876543210", address: "Mumbai" },
    );
    assert.deepEqual(changed, ["address"]);
  });
});

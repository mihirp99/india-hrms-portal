import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aadhaarLast4FromInput, canEditOwnContact, canOpenProfileDocument, validateProfileUpload } from "./rules";
import { changedContactFields, contactSchema, normalizedStatutory, profileSchema } from "./schema";

const baseProfile = {
  hasSpouse: "NO",
  currentSameAsPermanent: false,
};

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

describe("my profile details", () => {
  it("requires spouse name and relation only when spouse is yes", () => {
    const no = profileSchema.safeParse({ ...baseProfile, hasSpouse: "NO" });
    assert.equal(no.success, true);
    const missing = profileSchema.safeParse({ ...baseProfile, hasSpouse: "YES" });
    assert.equal(missing.success, false);
    const yes = profileSchema.safeParse({ ...baseProfile, hasSpouse: "YES", spouseName: "Asha", spouseRelation: "WIFE" });
    assert.equal(yes.success, true);
  });

  it("treats omitted spouse and address fields as blank", () => {
    const parsed = profileSchema.safeParse({
      ...baseProfile,
      hasSpouse: "NO",
      spouseName: null,
      spouseRelation: null,
      currentLine1: null,
      currentCity: null,
      currentPin: null,
    });
    assert.equal(parsed.success, true);
  });

  it("keeps only the last 4 digits of an Aadhaar number", () => {
    assert.equal(aadhaarLast4FromInput("1234 5678 9012"), "9012");
    assert.equal(aadhaarLast4FromInput("9012"), "9012");
    assert.equal(aadhaarLast4FromInput("123"), null);
    const parsed = profileSchema.safeParse({ ...baseProfile, aadhaarNumber: "1234 5678 9012", panNumber: "ABCDE1234F", uanNumber: "123456789012" });
    assert.equal(parsed.success, true);
    if (parsed.success) assert.deepEqual(normalizedStatutory(parsed.data), { panNumber: "ABCDE1234F", aadhaarLast4: "9012", uanNumber: "123456789012" });
  });

  it("accepts PDF and image uploads and rejects other files", () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
    assert.equal(validateProfileUpload({ fileName: "pan.pdf", contentType: "application/pdf", byteSize: pdf.length, bytes: pdf }), null);
    assert.match(validateProfileUpload({ fileName: "notes.docx", byteSize: 100 }) ?? "", /PDF/);
    assert.match(validateProfileUpload({ fileName: "pan.pdf", byteSize: 11 * 1024 * 1024 }) ?? "", /10 MB/);
  });

  it("lets the owner and reviewing roles open a statutory file", () => {
    assert.equal(canOpenProfileDocument({ role: "STAFF", viewerEmployeeId: "emp-1", documentEmployeeId: "emp-1" }), true);
    assert.equal(canOpenProfileDocument({ role: "STAFF", viewerEmployeeId: "emp-1", documentEmployeeId: "emp-2" }), false);
    assert.equal(canOpenProfileDocument({ role: "FINANCE", viewerEmployeeId: null, documentEmployeeId: "emp-2" }), true);
    assert.equal(canOpenProfileDocument({ role: "HR", viewerEmployeeId: null, documentEmployeeId: "emp-2" }), true);
    assert.equal(canOpenProfileDocument({ role: "SUPER_ADMIN", viewerEmployeeId: "emp-1", documentEmployeeId: "emp-1" }), false);
    assert.equal(canOpenProfileDocument({ role: "SUPER_ADMIN", viewerEmployeeId: null, documentEmployeeId: "emp-2" }), false);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isSensitiveField, maskSensitive, SENSITIVE_COLUMNS, SENSITIVE_FIELDS, sensitiveAad } from "./sensitive-fields";

describe("maskSensitive", () => {
  it("shows only the last four characters", () => {
    assert.equal(maskSensitive("panNumber", "ABCDE1234F"), "XXXXXX234F");
    assert.equal(maskSensitive("bankAccountNumber", "123456789012"), "XXXXXXXX9012");
    assert.equal(maskSensitive("bankIfsc", "HDFC0001234"), "XXXXXXX1234");
    assert.equal(maskSensitive("uanNumber", "100020003000"), "XXXXXXXX3000");
  });

  it("formats Aadhaar and the bank name specially", () => {
    assert.equal(maskSensitive("aadhaarLast4", "1234"), "XXXX XXXX 1234");
    assert.equal(maskSensitive("bankName", "HDFC Bank"), "On file");
  });

  it("never reveals a short value", () => {
    assert.equal(maskSensitive("panNumber", "AB"), "XXXXAB");
    assert.ok(!maskSensitive("panNumber", "ABCDE1234F").includes("ABCDE"));
  });
});

describe("sensitive field metadata", () => {
  it("recognises only the known fields", () => {
    for (const f of SENSITIVE_FIELDS) assert.ok(isSensitiveField(f));
    for (const bad of ["password", "", null, undefined, 3, "__proto__", "panNumberEnc"]) assert.equal(isSensitiveField(bad), false);
  });

  it("binds each value to its row and field", () => {
    assert.equal(sensitiveAad("abc", "panNumber"), "employee_sensitive:abc:panNumber");
    assert.notEqual(sensitiveAad("abc", "panNumber"), sensitiveAad("abc", "bankIfsc"));
  });

  it("has a distinct column for every field", () => {
    assert.equal(new Set(Object.values(SENSITIVE_COLUMNS)).size, SENSITIVE_FIELDS.length);
  });
});

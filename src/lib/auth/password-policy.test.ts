import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generateTempPassword, validateNewPassword } from "./password-policy";

describe("generateTempPassword", () => {
  it("makes 12 readable characters with upper, lower and a number", () => {
    for (let i = 0; i < 200; i++) {
      const p = generateTempPassword();
      assert.equal(p.length, 12);
      assert.match(p, /[A-Z]/);
      assert.match(p, /[a-z]/);
      assert.match(p, /[0-9]/);
      assert.doesNotMatch(p, /[0OIl1]/, "no look-alike characters");
    }
  });

  it("does not repeat", () => {
    const seen = new Set(Array.from({ length: 500 }, () => generateTempPassword()));
    assert.equal(seen.size, 500);
  });

  it("always passes its own policy", () => {
    for (let i = 0; i < 100; i++) assert.equal(validateNewPassword(generateTempPassword()), null);
  });
});

describe("validateNewPassword", () => {
  it("rejects short, single-case and number-less passwords", () => {
    assert.ok(validateNewPassword("Short1a"));
    assert.ok(validateNewPassword("alllowercase123"));
    assert.ok(validateNewPassword("ALLUPPERCASE123"));
    assert.ok(validateNewPassword("NoNumbersHereAtAll"));
  });

  it("accepts a good password", () => {
    assert.equal(validateNewPassword("Maple-River-2027"), null);
  });

  it("rejects reusing the current password", () => {
    assert.ok(validateNewPassword("Maple-River-2027", { currentPassword: "Maple-River-2027" }));
  });

  it("rejects passwords containing the email name or first name", () => {
    assert.ok(validateNewPassword("Vaibhav-Rocks-2027", { name: "Vaibhav Saxena" }));
    assert.ok(validateNewPassword("Mihirpandya99Abc", { email: "mihirpandya99@example.com" }));
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashResetToken, newResetToken, resetLinkPath, resetTokenExpiry, RESET_TOKEN_MINUTES } from "./password-reset-token";

describe("password reset tokens", () => {
  it("stores only a hash, and the same token always hashes the same way", () => {
    const token = newResetToken();
    assert.equal(hashResetToken(token), hashResetToken(token));
    assert.notEqual(hashResetToken(token), token);
    assert.notEqual(hashResetToken(token), hashResetToken(newResetToken()));
  });

  it("expires one hour after it is created", () => {
    const now = new Date("2026-12-24T05:00:00.000Z");
    assert.equal(resetTokenExpiry(now).getTime() - now.getTime(), RESET_TOKEN_MINUTES * 60_000);
  });

  it("puts the token in the reset page address", () => {
    assert.equal(resetLinkPath("abc+def"), "/reset-password?token=abc%2Bdef");
  });
});

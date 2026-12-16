import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readSmtpConfig, safeErrorMessage } from "./smtp-config";

describe("readSmtpConfig", () => {
  it("is null when email is not set up", () => {
    assert.equal(readSmtpConfig({}), null);
    assert.equal(readSmtpConfig({ SMTP_HOST: "", SMTP_FROM: "" }), null);
    assert.equal(readSmtpConfig({ SMTP_HOST: "smtp.example.com" }), null, "a sender address is required");
    assert.equal(readSmtpConfig({ SMTP_FROM: "HR <hr@example.com>" }), null, "a host is required");
  });
  it("reads a full configuration", () => {
    assert.deepEqual(readSmtpConfig({ SMTP_HOST: " smtp.example.com ", SMTP_PORT: "587", SMTP_USER: "u", SMTP_PASSWORD: "p", SMTP_FROM: "HR <hr@example.com>", SMTP_SECURE: "false" }), {
      host: "smtp.example.com",
      port: 587,
      secure: false,
      user: "u",
      password: "p",
      from: "HR <hr@example.com>",
    });
  });
  it("treats port 465 as TLS unless told otherwise, and defaults sensibly", () => {
    assert.equal(readSmtpConfig({ SMTP_HOST: "h", SMTP_FROM: "a@b.c", SMTP_PORT: "465" })?.secure, true);
    assert.equal(readSmtpConfig({ SMTP_HOST: "h", SMTP_FROM: "a@b.c", SMTP_PORT: "465", SMTP_SECURE: "false" })?.secure, false);
    assert.equal(readSmtpConfig({ SMTP_HOST: "h", SMTP_FROM: "a@b.c" })?.port, 587);
    assert.equal(readSmtpConfig({ SMTP_HOST: "h", SMTP_FROM: "a@b.c", SMTP_PORT: "abc" })?.port, 587);
    assert.equal(readSmtpConfig({ SMTP_HOST: "h", SMTP_FROM: "a@b.c", SMTP_SECURE: "true" })?.port, 465);
  });
  it("allows servers without a login", () => {
    const config = readSmtpConfig({ SMTP_HOST: "h", SMTP_FROM: "a@b.c" });
    assert.equal(config?.user, null);
    assert.equal(config?.password, null);
  });
});

describe("safeErrorMessage", () => {
  it("removes secrets and keeps one short line", () => {
    const message = safeErrorMessage(new Error("Invalid login for hunter2 \n 535 bad"), ["hunter2", null, "ab"]);
    assert.doesNotMatch(message, /hunter2/);
    assert.doesNotMatch(message, /\n/);
    assert.match(message, /\*\*\*/);
    assert.equal(safeErrorMessage("x".repeat(500)).length, 300);
    assert.equal(safeErrorMessage(undefined), "Unknown error");
  });
});

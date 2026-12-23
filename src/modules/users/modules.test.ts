import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canOpenModule } from "@/modules/registry";
import { defaultModuleKeys, sanitizeModuleKeys } from "./modules";

describe("module assignment", () => {
  it("keeps Admin control modules even when they are left unticked", () => {
    const keys = sanitizeModuleKeys("ADMIN", ["employees"]);
    assert.ok(keys.includes("users"));
    assert.ok(keys.includes("audit"));
    assert.ok(keys.includes("settings"));
    assert.ok(keys.includes("employees"));
    assert.equal(keys.includes("leave"), false);
  });

  it("does not give IT Admin attendance, leave or policies", () => {
    const keys = defaultModuleKeys("IT_ADMIN");
    assert.ok(keys.includes("support-tickets"));
    assert.ok(keys.includes("users"));
    assert.equal(keys.includes("attendance"), false);
    assert.equal(keys.includes("leave"), false);
    assert.equal(keys.includes("policies"), false);
    assert.equal(keys.includes("employees"), false);
  });

  it("lets an unrestricted account open every module its role allows", () => {
    assert.equal(canOpenModule("STAFF", "leave", null), true);
    assert.equal(canOpenModule("ADMIN", "leave", null), false);
    assert.equal(canOpenModule("SUPER_ADMIN", "leave", null), true);
    assert.equal(canOpenModule("IT_ADMIN", "employees", null), false);
  });

  it("limits a restricted account to the ticked modules", () => {
    assert.equal(canOpenModule("STAFF", "leave", ["my-profile"]), false);
    assert.equal(canOpenModule("STAFF", "my-profile", ["my-profile"]), true);
    assert.equal(canOpenModule("STAFF", "notifications", ["my-profile"]), true);
    assert.equal(canOpenModule("STAFF", "auth", ["my-profile"]), true);
    assert.equal(canOpenModule("STAFF", "expenses", ["my-profile"]), false);
  });
});

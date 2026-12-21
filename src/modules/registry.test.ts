import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ROLES } from "@/lib/rbac/roles";
import { canAccessModule, MODULES, modulesForRole } from "@/modules/registry";

describe("module registry", () => {
  it("has unique, URL-safe keys", () => {
    const keys = MODULES.map((m) => m.key);
    assert.equal(new Set(keys).size, keys.length, "duplicate module key");
    for (const k of keys) assert.match(k, /^[a-z]+(-[a-z]+)*$/, `bad key: ${k}`);
  });

  it("gives every module at least one role and a known owner", () => {
    for (const m of MODULES) {
      assert.ok(m.roles.length > 0, `${m.key} has no roles`);
      assert.ok(m.owner === "mihir" || m.owner === "vaibhav", `${m.key} has unknown owner`);
    }
  });

  it("denies unknown modules", () => {
    for (const r of ROLES) assert.equal(canAccessModule(r, "nope"), false);
  });

  it("keeps sensitive modules away from Staff", () => {
    for (const key of ["users", "audit", "employees", "onboarding", "payroll", "settings"]) {
      assert.equal(canAccessModule("STAFF", key), false, `${key} must not be open to STAFF`);
    }
  });

  it("keeps Finance modules away from HR", () => {
    assert.equal(canAccessModule("HR", "payroll"), false);
  });

  it("only lets Admin manage users and the audit trail", () => {
    for (const r of ROLES) {
      assert.equal(canAccessModule(r, "users"), r === "ADMIN");
      assert.equal(canAccessModule(r, "audit"), r === "ADMIN");
    }
  });

  it("opens the shared engines (notifications and approvals) to every role, with a screen", () => {
    for (const key of ["notifications", "approvals"]) {
      const mod = MODULES.find((m) => m.key === key);
      assert.equal(mod?.status, "live", `${key} should be live`);
      assert.equal(mod?.hasScreen, true, `${key} should have a screen`);
      for (const r of ROLES) assert.equal(canAccessModule(r, key), true, `${key} must be open to ${r}`);
    }
  });

  it("lets Finance open Employee master and keeps Staff out", () => {
    assert.equal(canAccessModule("ADMIN", "employees"), true);
    assert.equal(canAccessModule("HR", "employees"), true);
    assert.equal(canAccessModule("FINANCE", "employees"), true);
    assert.equal(canAccessModule("STAFF", "employees"), false);
    assert.equal(canAccessModule("FINANCE", "onboarding"), false);
    assert.equal(canAccessModule("FINANCE", "org-masters"), false);
  });

  it("lists modules per role", () => {
    assert.ok(modulesForRole("STAFF", { hasScreen: true }).some((m) => m.key === "attendance"));
    assert.ok(!modulesForRole("STAFF", { hasScreen: true }).some((m) => m.key === "users"));
    assert.ok(modulesForRole("FINANCE", { hasScreen: true }).some((m) => m.key === "employees"));
  });
});

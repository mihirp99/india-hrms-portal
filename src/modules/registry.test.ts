import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ROLES } from "@/lib/rbac/roles";
import { canAccessModule, canOpenModule, MODULES, modulesForRole } from "@/modules/registry";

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
    for (const key of ["payroll", "payslips"]) {
      assert.equal(canAccessModule("HR", key), false, `${key} must be closed to HR`);
      assert.equal(canAccessModule("FINANCE", key), true, `${key} must be open to FINANCE`);
    }
  });

  it("opens expense claims to everyone except IT Admin", () => {
    for (const r of ROLES) assert.equal(canAccessModule(r, "expenses"), r !== "IT_ADMIN", `expenses for ${r}`);
  });

  it("lets Finance use their own attendance, regularisation, WFH and leave", () => {
    for (const key of ["attendance", "regularisation", "wfh", "leave"]) assert.equal(canAccessModule("FINANCE", key), true, `${key} must be open to FINANCE`);
  });

  it("gives Reporting Managers the employee modules and no confidential ones", () => {
    assert.deepEqual(modulesForRole("REPORTING_MANAGER").map((m) => m.key), modulesForRole("STAFF").map((m) => m.key));
    for (const key of ["employees", "payroll", "users", "audit"]) assert.equal(canAccessModule("REPORTING_MANAGER", key), false);
  });

  it("lets Admin, Super Admin and IT Admin open user access, and keeps the audit trail for Admin roles", () => {
    for (const r of ROLES) {
      assert.equal(canAccessModule(r, "users"), r === "ADMIN" || r === "SUPER_ADMIN" || r === "IT_ADMIN");
      assert.equal(canAccessModule(r, "audit"), r === "ADMIN" || r === "SUPER_ADMIN");
    }
  });

  it("keeps attendance and leave away from Admin and IT Admin, and opens them to Super Admin", () => {
    for (const key of ["attendance", "leave", "approvals", "wfh", "regularisation"]) {
      assert.equal(canAccessModule("ADMIN", key), false, `${key} must be closed to ADMIN`);
      assert.equal(canAccessModule("IT_ADMIN", key), false, `${key} must be closed to IT_ADMIN`);
      assert.equal(canAccessModule("HR", key), true, `${key} must stay open to HR`);
      assert.equal(canAccessModule("SUPER_ADMIN", key), true, `${key} must be open to SUPER_ADMIN`);
    }
  });

  it("keeps the Approvals screen off Staff", () => {
    assert.equal(canAccessModule("STAFF", "approvals"), false);
    assert.equal(canAccessModule("HR", "approvals"), true);
    assert.equal(canAccessModule("FINANCE", "approvals"), true);
  });

  it("opens notifications to every role and support tickets to IT Admin", () => {
    for (const r of ROLES) assert.equal(canAccessModule(r, "notifications"), true, `notifications must be open to ${r}`);
    assert.equal(canAccessModule("IT_ADMIN", "support-tickets"), true);
    assert.equal(canAccessModule("IT_ADMIN", "policies"), false);
  });

  it("lets Finance open Employee master and keeps Staff out", () => {
    assert.equal(canAccessModule("SUPER_ADMIN", "employees"), true);
    assert.equal(canAccessModule("ADMIN", "employees"), true);
    assert.equal(canAccessModule("HR", "employees"), true);
    assert.equal(canAccessModule("FINANCE", "employees"), true);
    assert.equal(canAccessModule("STAFF", "employees"), false);
    assert.equal(canAccessModule("FINANCE", "onboarding"), false);
    assert.equal(canAccessModule("FINANCE", "org-masters"), false);
  });

  it("gives IT Admin system configuration and keeps employee data closed", () => {
    for (const key of ["users", "settings", "microsoft", "support-tickets"]) assert.equal(canAccessModule("IT_ADMIN", key), true, `${key} must be open to IT_ADMIN`);
    for (const key of ["employees", "onboarding", "payroll", "payslips", "expenses", "exit", "documents", "reports"]) {
      assert.equal(canAccessModule("IT_ADMIN", key), false, `${key} must be closed to IT_ADMIN`);
    }
    assert.equal(canOpenModule("IT_ADMIN", "settings", ["users"]), true);
  });

  it("lists modules per role", () => {
    assert.ok(modulesForRole("STAFF", { hasScreen: true }).some((m) => m.key === "attendance"));
    assert.ok(!modulesForRole("STAFF", { hasScreen: true }).some((m) => m.key === "users"));
    assert.ok(modulesForRole("FINANCE", { hasScreen: true }).some((m) => m.key === "employees"));
  });
});

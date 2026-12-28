import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assignableUserRoles, canAssignModules, canManageAccount, canManageUsers, checkUserChange, type RuleTarget } from "./rules";
import { createUserSchema, accessActionSchema } from "./schema";

const staff: RuleTarget = { id: "u-staff", role: "STAFF", status: "ACTIVE" };
const admin: RuleTarget = { id: "u-admin", role: "ADMIN", status: "ACTIVE" };

describe("checkUserChange", () => {
  it("allows an Admin to change someone else", () => {
    assert.equal(checkUserChange({ actorId: "me", target: staff, change: { type: "role", role: "HR" }, otherActiveAdmins: 1 }), null);
    assert.equal(checkUserChange({ actorId: "me", target: staff, change: { type: "status", status: "DEACTIVATED" }, otherActiveAdmins: 1 }), null);
    assert.equal(checkUserChange({ actorId: "me", target: staff, change: { type: "status", status: "DELETED" }, otherActiveAdmins: 1 }), null);
    assert.equal(checkUserChange({ actorId: "me", target: staff, change: { type: "reset-password" }, otherActiveAdmins: 1 }), null);
  });

  it("blocks changing your own account", () => {
    for (const change of [{ type: "role", role: "STAFF" }, { type: "status", status: "LOCKED" }, { type: "reset-password" }] as const) {
      assert.ok(checkUserChange({ actorId: staff.id, target: staff, change, otherActiveAdmins: 3 }));
    }
  });

  it("blocks no-op changes", () => {
    assert.ok(checkUserChange({ actorId: "me", target: staff, change: { type: "role", role: "STAFF" }, otherActiveAdmins: 1 }));
    assert.ok(checkUserChange({ actorId: "me", target: staff, change: { type: "status", status: "ACTIVE" }, otherActiveAdmins: 1 }));
  });

  it("never removes the last active Admin", () => {
    assert.ok(checkUserChange({ actorId: "me", target: admin, change: { type: "role", role: "HR" }, otherActiveAdmins: 0 }));
    assert.ok(checkUserChange({ actorId: "me", target: admin, change: { type: "status", status: "DEACTIVATED" }, otherActiveAdmins: 0 }));
    assert.ok(checkUserChange({ actorId: "me", target: admin, change: { type: "status", status: "DELETED" }, otherActiveAdmins: 0 }));
    assert.ok(checkUserChange({ actorId: "me", target: { ...staff, status: "DELETED" }, change: { type: "status", status: "ACTIVE" }, otherActiveAdmins: 1 }));
    assert.equal(checkUserChange({ actorId: "me", target: admin, change: { type: "role", role: "HR" }, otherActiveAdmins: 1 }), null);
  });
});

describe("createUserSchema", () => {
  it("normalises the email and trims the name", () => {
    const r = createUserSchema.parse({ name: "  Asha Patel ", email: " Asha.Patel@SolidCAM.com ", role: "HR" });
    assert.deepEqual(r, { name: "Asha Patel", email: "asha.patel@solidcam.com", role: "HR" });
  });

  it("rejects bad input", () => {
    assert.equal(createUserSchema.safeParse({ name: "A", email: "a@b.com", role: "HR" }).success, false);
    assert.equal(createUserSchema.safeParse({ name: "Asha", email: "not-an-email", role: "HR" }).success, false);
    assert.equal(createUserSchema.safeParse({ name: "Asha", email: "a@b.com", role: "SUPERUSER" }).success, false);
  });
});

describe("accessActionSchema", () => {
  it("only accepts the known actions", () => {
    for (const a of ["deactivate", "activate", "delete", "clear-lockout"]) assert.equal(accessActionSchema.safeParse(a).success, true);
    assert.equal(accessActionSchema.safeParse("lock").success, false);
    assert.equal(accessActionSchema.safeParse("erase").success, false);
  });
});

describe("canAssignModules", () => {
  it("allows only a Super Admin to assign modules", () => {
    assert.equal(canAssignModules("SUPER_ADMIN"), true);
    assert.equal(canAssignModules("ADMIN"), false);
    assert.equal(canAssignModules("IT_ADMIN"), false);
    assert.equal(canAssignModules("HR"), false);
  });
});

describe("who manages portal accounts", () => {
  it("lets Super Admin, Admin and IT Admin manage accounts", () => {
    for (const role of ["SUPER_ADMIN", "ADMIN", "IT_ADMIN"] as const) assert.equal(canManageUsers(role), true);
    for (const role of ["HR", "FINANCE", "STAFF"] as const) {
      assert.equal(canManageUsers(role), false);
      assert.deepEqual(assignableUserRoles(role), []);
    }
  });

  it("keeps Admin and Super Admin accounts away from IT Admin", () => {
    assert.deepEqual([...assignableUserRoles("IT_ADMIN")], ["IT_ADMIN", "HR", "FINANCE", "REPORTING_MANAGER", "STAFF"]);
    assert.equal(canManageAccount("IT_ADMIN", "ADMIN"), false);
    assert.equal(canManageAccount("IT_ADMIN", "SUPER_ADMIN"), false);
    assert.equal(canManageAccount("IT_ADMIN", "STAFF"), true);
  });

  it("keeps Super Admin accounts for Super Admin", () => {
    assert.equal(canManageAccount("ADMIN", "SUPER_ADMIN"), false);
    assert.equal(canManageAccount("ADMIN", "ADMIN"), true);
    assert.equal(canManageAccount("SUPER_ADMIN", "SUPER_ADMIN"), true);
  });
});

import { isTechnicalAdminRole, ROLES, type Role } from "@/lib/rbac/roles";

export type AccountStatus = "ACTIVE" | "LOCKED" | "DEACTIVATED" | "DELETED";

export interface RuleTarget {
  id: string;
  role: Role;
  status: AccountStatus;
}

export type UserChange = { type: "role"; role: Role } | { type: "status"; status: AccountStatus } | { type: "reset-password" };

/** Super Admin, Admin and IT Admin manage portal accounts. */
export function canManageUsers(role: Role): boolean {
  return isTechnicalAdminRole(role);
}

/** HR and Finance can reveal PAN and Aadhaar, so IT Admin must not be able to create or take over those logins. */
const IT_MANAGED_ROLES: readonly Role[] = ["IT_ADMIN", "REPORTING_MANAGER", "STAFF"];

/** Roles this actor may give to an account. */
export function assignableUserRoles(actorRole: Role): readonly Role[] {
  if (actorRole === "SUPER_ADMIN") return ROLES;
  if (actorRole === "ADMIN") return ROLES.filter((role) => role !== "SUPER_ADMIN");
  if (actorRole === "IT_ADMIN") return IT_MANAGED_ROLES;
  return [];
}

/** Whether this actor may change an account that currently has `targetRole`. */
export function canManageAccount(actorRole: Role, targetRole: Role): boolean {
  return assignableUserRoles(actorRole).includes(targetRole);
}

/** Only a Super Admin chooses which modules an account can open. */
export function canAssignModules(role: Role): boolean {
  return role === "SUPER_ADMIN";
}

/**
 * The safety rules for Admin user management, kept free of database code so they are easy to test.
 * Returns a friendly error message, or null when the change is allowed.
 *
 * `otherActiveAdmins` = how many ACTIVE admins exist besides the person being changed.
 */
export function checkUserChange(input: { actorId: string; target: RuleTarget; change: UserChange; otherActiveAdmins: number }): string | null {
  const { actorId, target, change, otherActiveAdmins } = input;

  if (actorId === target.id) {
    return change.type === "reset-password"
      ? "Use the Change password page for your own account."
      : "You cannot change your own role or status. Ask another Admin.";
  }

  if (target.status === "DELETED") return "This account was deleted. The records are kept, and portal access cannot be restored from here.";
  if (change.type === "role" && change.role === target.role) return "This person already has that role.";
  if (change.type === "status" && change.status === target.status) return "The account is already in that state.";

  const losesAdmin =
    target.role === "ADMIN" &&
    target.status === "ACTIVE" &&
    ((change.type === "role" && change.role !== "ADMIN") || (change.type === "status" && change.status !== "ACTIVE"));
  if (losesAdmin && otherActiveAdmins < 1) return "There must always be at least one active Admin.";

  return null;
}

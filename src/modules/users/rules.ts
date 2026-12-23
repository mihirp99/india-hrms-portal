import type { Role } from "@/lib/rbac/roles";

export type AccountStatus = "ACTIVE" | "LOCKED" | "DEACTIVATED" | "DELETED";

export interface RuleTarget {
  id: string;
  role: Role;
  status: AccountStatus;
}

export type UserChange = { type: "role"; role: Role } | { type: "status"; status: AccountStatus } | { type: "reset-password" };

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

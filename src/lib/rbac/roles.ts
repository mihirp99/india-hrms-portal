/**
 * Roles are plain strings so this file is safe to import from both server and client code.
 * They mirror the `Role` enum in prisma/schema/identity.prisma - keep the two in sync.
 */
export const ROLES = ["ADMIN", "HR", "FINANCE", "STAFF"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Admin",
  HR: "HR",
  FINANCE: "Finance",
  STAFF: "Staff",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  ADMIN: "Controls access, roles and company setup.",
  HR: "Owns people records, onboarding, holidays and policies.",
  FINANCE: "Owns money steps: payroll inputs, claims and reimbursements.",
  STAFF: "Uses their own profile, attendance, leave and requests.",
};

/** Where each role lands after login. Each path has its own guarded page. */
export const ROLE_HOME: Record<Role, string> = {
  ADMIN: "/admin",
  HR: "/hr",
  FINANCE: "/finance",
  STAFF: "/staff",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

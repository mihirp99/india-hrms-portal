/**
 * Roles are plain strings so this file is safe to import from both server and client code.
 * They mirror the `Role` enum in prisma/schema/identity.prisma - keep the two in sync.
 */
export const ROLES = ["SUPER_ADMIN", "ADMIN", "HR", "FINANCE", "STAFF", "IT_ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  HR: "HR",
  FINANCE: "Finance",
  STAFF: "Staff",
  IT_ADMIN: "IT Admin",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  SUPER_ADMIN: "Opens every portal module. Sensitive employee details such as PAN and Aadhaar stay hidden.",
  ADMIN: "Controls access, roles and company setup.",
  HR: "Owns people records, onboarding, holidays and policies.",
  FINANCE: "Owns money steps: payroll inputs, claims and reimbursements.",
  STAFF: "Uses their own profile, attendance, leave and requests.",
  IT_ADMIN: "Helps with portal sign-in problems and closes support tickets.",
};

/** Where each role lands after login. Each path has its own guarded page. */
export const ROLE_HOME: Record<Role, string> = {
  SUPER_ADMIN: "/admin",
  ADMIN: "/admin",
  HR: "/hr",
  FINANCE: "/finance",
  STAFF: "/staff",
  IT_ADMIN: "/it-admin",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Admin and Super Admin share portal-control powers. Sensitive-data viewing is decided separately. */
export function isAdminRole(role: Role): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

/**
 * Roles are plain strings so this file is safe to import from both server and client code.
 * They mirror the `Role` enum in prisma/schema/identity.prisma - keep the two in sync.
 */
export const ROLES = ["IT_ADMIN", "HR", "FINANCE", "REPORTING_MANAGER", "STAFF", "SUPER_ADMIN", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  HR: "HR Admin",
  FINANCE: "Finance Admin",
  REPORTING_MANAGER: "Reporting Manager",
  STAFF: "Employee",
  IT_ADMIN: "Technical Admin (IT)",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  SUPER_ADMIN: "Opens every portal module. Sensitive employee details such as PAN and Aadhaar stay hidden.",
  ADMIN: "Controls access, roles and company setup.",
  HR: "Employee records, onboarding, attendance, leave, WFH, holidays, documents, policies and own expense claims. No payroll or payslips.",
  FINANCE: "Payroll, payslips, expenses and employment details, plus own attendance, leave and WFH. Finance users who manage people also see those of their direct reports.",
  REPORTING_MANAGER: "Own self-service plus the attendance, leave and WFH of their direct reports. No salary or confidential HR records.",
  STAFF: "Own profile, attendance, leave, WFH, payslips, expense claims and personal documents.",
  IT_ADMIN: "Employee, Reporting Manager and IT accounts, integrations and system configuration. No access to confidential employee data.",
};

/** Where each role lands after login. Each path has its own guarded page. */
export const ROLE_HOME: Record<Role, string> = {
  SUPER_ADMIN: "/admin",
  ADMIN: "/admin",
  HR: "/hr",
  FINANCE: "/finance",
  REPORTING_MANAGER: "/staff",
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

/** Roles that run user accounts and company settings. IT Admin gets these without any employee data. */
export function isTechnicalAdminRole(role: Role): boolean {
  return isAdminRole(role) || role === "IT_ADMIN";
}

/** The Reporting Manager role sees the attendance, leave and WFH of their direct reports. */
export function isReportingManagerRole(role: Role): boolean {
  return role === "REPORTING_MANAGER";
}

/** Finance users can also manage people. They see the same team views, but only when someone reports to them. */
export function canLeadTeam(role: Role): boolean {
  return isReportingManagerRole(role) || role === "FINANCE";
}

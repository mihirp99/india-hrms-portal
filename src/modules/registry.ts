import type { Role } from "@/lib/rbac/roles";

/**
 * THE MODULE REGISTRY - the single source of truth for "which module exists, who owns it,
 * and which roles may open it". The sidebar, the dashboards, the access matrix and the
 * route guards all read from this list.
 *
 * To add or change a module's access, edit it HERE (see docs/MODULES.md and docs/BUILDING_A_MODULE.md).
 * Changing the `roles` of an existing module is a security change: ask Mihir to review the PR.
 */

export type ModuleOwner = "mihir" | "vaibhav";
export type ModuleStatus = "live" | "in-progress" | "planned";
export type ModulePhase = 1 | 2;

export interface HrmsModule {
  /** URL slug: the module page lives at /modules/<key>. Lowercase, hyphens only. */
  key: string;
  name: string;
  description: string;
  owner: ModuleOwner;
  phase: ModulePhase;
  status: ModuleStatus;
  /** Roles allowed to open this module. */
  roles: readonly Role[];
  /** false = backend engine / foundation piece with no screen of its own (not shown in the menu). */
  hasScreen: boolean;
}

const ALL: readonly Role[] = ["SUPER_ADMIN", "ADMIN", "HR", "FINANCE", "REPORTING_MANAGER", "STAFF", "IT_ADMIN"];
const PEOPLE: readonly Role[] = ["SUPER_ADMIN", "HR", "FINANCE", "REPORTING_MANAGER", "STAFF"];
const ADMIN_HR: readonly Role[] = ["SUPER_ADMIN", "ADMIN", "HR"];
const ADMIN_HR_FINANCE: readonly Role[] = ["SUPER_ADMIN", "ADMIN", "HR", "FINANCE"];
const EVERYONE_EXCEPT_IT: readonly Role[] = ["SUPER_ADMIN", "ADMIN", "HR", "FINANCE", "REPORTING_MANAGER", "STAFF"];

export const MODULES: readonly HrmsModule[] = [
  // ------------------------------------------------------------------ Mihir
  { key: "auth", name: "Authentication & sessions", description: "Login, logout, session cookie, lockout after failed attempts, and a forgot-password link. Later: 2FA, Microsoft sign-in.", owner: "mihir", phase: 1, status: "live", roles: ALL, hasScreen: false },
  { key: "rbac", name: "Roles & permissions (RBAC)", description: "Role checks on every page and API. Reporting managers see their own team's attendance, leave and WFH.", owner: "mihir", phase: 1, status: "live", roles: ALL, hasScreen: false },
  { key: "users", name: "User & access management", description: "Super Admin, Admin and Technical Admin (IT) create users and assign roles. Technical Admin (IT) manages only Employee, Reporting Manager and Technical Admin (IT) accounts. Only Super Admin assigns modules. Accounts can be deactivated or deleted.", owner: "mihir", phase: 1, status: "live", roles: ["SUPER_ADMIN", "ADMIN", "IT_ADMIN"], hasScreen: true },
  { key: "audit", name: "Audit trail", description: "Who changed what and when, for sensitive actions. Admin and Super Admin viewer.", owner: "mihir", phase: 1, status: "live", roles: ["SUPER_ADMIN", "ADMIN"], hasScreen: true },
  { key: "employees", name: "Employee master", description: "Employee records: personal, job, reporting manager, portal login link. Super Admin, Admin, HR and Finance can open the records. Finance sees employment and statutory details only. Adding and editing stays with Super Admin, Admin and HR. PAN, Aadhaar and UAN are encrypted. Admin, HR and Finance can reveal them. Super Admin cannot view them. Employees update their own sensitive details in My profile.", owner: "mihir", phase: 1, status: "live", roles: ADMIN_HR_FINANCE, hasScreen: true },
  { key: "onboarding", name: "New joiner & Day-1 onboarding", description: "Register a new joiner on top of the Employee master, generate a Day-1 checklist from a template, track tasks by owner (Admin, HR, Finance, reporting manager) and send a welcome message. Microsoft account creation is a manual task for now.", owner: "mihir", phase: 1, status: "live", roles: ADMIN_HR, hasScreen: true },
  { key: "attendance", name: "Attendance", description: "Check-in / check-out with server time (IST), breaks, weekly offs and holidays. Office hours are fixed.", owner: "mihir", phase: 1, status: "live", roles: PEOPLE, hasScreen: true },
  { key: "regularisation", name: "Attendance regularisation", description: "Request a correction for a wrong or missing punch; reporting manager then HR approve; approved punches are written with source REGULARISATION.", owner: "mihir", phase: 1, status: "live", roles: PEOPLE, hasScreen: true },
  { key: "leave", name: "Leave management", description: "HR defines leave types; employees, HR and Finance apply and see balances; the reporting manager then HR approve; balances are an immutable ledger.", owner: "mihir", phase: 1, status: "live", roles: PEOPLE, hasScreen: true },
  { key: "approvals", name: "Approvals", description: "Approve or reject requests waiting for you and follow your own. The shared engine behind leave, WFH, regularisation and (Phase 2) expenses. Employees and Reporting Managers decide a request from the leave, WFH or regularisation page.", owner: "mihir", phase: 1, status: "live", roles: ["SUPER_ADMIN", "HR", "FINANCE"], hasScreen: true },
  { key: "notifications", name: "Notifications", description: "In-portal alerts (the bell) and transactional email for approvals and, later, leave, attendance and onboarding.", owner: "mihir", phase: 1, status: "live", roles: ALL, hasScreen: true },
  { key: "support-tickets", name: "Support tickets", description: "Raise a request or a problem with the portal. Technical Admin (IT) sees every ticket and closes it.", owner: "mihir", phase: 1, status: "live", roles: ALL, hasScreen: true },
  { key: "reports", name: "Reports & Excel export", description: "Attendance, leave and people reports with role-restricted downloads.", owner: "mihir", phase: 2, status: "planned", roles: ["SUPER_ADMIN", "ADMIN", "HR", "FINANCE"], hasScreen: true },
  { key: "expenses", name: "Expense claims & reimbursement", description: "Employee claim, approver confirms, Finance pays or returns. HR submits only their own claims.", owner: "mihir", phase: 2, status: "planned", roles: EVERYONE_EXCEPT_IT, hasScreen: true },
  { key: "payroll", name: "Payroll", description: "Payroll period, inputs from attendance/leave/claims, calculate, review, lock.", owner: "mihir", phase: 2, status: "planned", roles: ["SUPER_ADMIN", "ADMIN", "FINANCE"], hasScreen: true },
  { key: "payslips", name: "Salary slips", description: "PDF slip after payroll lock; employees see only their own. Finance manages them.", owner: "mihir", phase: 2, status: "planned", roles: ["SUPER_ADMIN", "ADMIN", "FINANCE", "REPORTING_MANAGER", "STAFF"], hasScreen: true },
  { key: "exit", name: "Resignation & exit", description: "Resignation, clearance checklist, last payslip path, access removal.", owner: "mihir", phase: 2, status: "planned", roles: EVERYONE_EXCEPT_IT, hasScreen: true },
  { key: "security-backup", name: "Data security & backup", description: "Encryption of sensitive fields, backups, restore drills.", owner: "mihir", phase: 2, status: "planned", roles: ["SUPER_ADMIN", "ADMIN"], hasScreen: false },
  { key: "microsoft", name: "Microsoft account & sign-in", description: "Create Microsoft work account for new joiners and optional Microsoft login. Skipped for now.", owner: "mihir", phase: 2, status: "planned", roles: ["SUPER_ADMIN", "ADMIN", "IT_ADMIN"], hasScreen: false },

  // ------------------------------------------------------------------ Vaibhav
  { key: "org-masters", name: "Organisation masters", description: "Departments, designations and office locations (simple CRUD lists). Interim version seeded by Mihir so the Employee master could ship; Vaibhav owns and may extend it.", owner: "vaibhav", phase: 1, status: "live", roles: ADMIN_HR, hasScreen: true },
  { key: "holidays", name: "Holiday calendar", description: "HR publishes company holidays; everyone views the calendar. Interim version built by Mihir so Leave could count holidays; Vaibhav owns and may extend it (see docs/HANDOFF_HOLIDAYS.md).", owner: "vaibhav", phase: 1, status: "live", roles: EVERYONE_EXCEPT_IT, hasScreen: true },
  { key: "policies", name: "Policies & acknowledgment", description: "HR publishes PDF policy versions; everyone reads and acknowledges the latest published version.", owner: "vaibhav", phase: 1, status: "live", roles: EVERYONE_EXCEPT_IT, hasScreen: true },
  { key: "documents", name: "HR document library", description: "Upload and download HR documents and forms with simple access rules.", owner: "vaibhav", phase: 1, status: "live", roles: EVERYONE_EXCEPT_IT, hasScreen: true },
  { key: "wfh", name: "Work-from-home requests", description: "Employee requests WFH days; approval uses the approvals engine.", owner: "vaibhav", phase: 1, status: "live", roles: PEOPLE, hasScreen: true },
  { key: "my-profile", name: "My profile", description: "Employee views own details and edits allowed fields.", owner: "vaibhav", phase: 1, status: "live", roles: ALL, hasScreen: true },
  { key: "directory", name: "Employee directory", description: "Searchable read-only list of colleagues (name, department, work contact).", owner: "vaibhav", phase: 1, status: "live", roles: EVERYONE_EXCEPT_IT, hasScreen: true },
  { key: "announcements", name: "Announcements", description: "HR posts company notices; everyone reads them.", owner: "vaibhav", phase: 1, status: "live", roles: EVERYONE_EXCEPT_IT, hasScreen: true },
  { key: "settings", name: "Company settings", description: "Company profile and basic configuration (working days, time zone, logo).", owner: "vaibhav", phase: 1, status: "live", roles: ["SUPER_ADMIN", "ADMIN", "IT_ADMIN"], hasScreen: true },
  { key: "celebrations", name: "Birthdays & anniversaries", description: "Friendly automatic wishes and a small celebrations widget.", owner: "vaibhav", phase: 2, status: "planned", roles: EVERYONE_EXCEPT_IT, hasScreen: true },
] as const;

export const OWNER_LABELS: Record<ModuleOwner, string> = { mihir: "Mihir", vaibhav: "Vaibhav" };

/** Modules that stay open even when Admin unticks them, so the account cannot lock itself out of portal control. */
export const LOCKED_MODULES: Partial<Record<Role, readonly string[]>> = {
  SUPER_ADMIN: ["users", "audit", "settings", "notifications"],
  ADMIN: ["users", "audit", "settings", "notifications"],
  IT_ADMIN: ["users", "settings", "support-tickets", "notifications"],
};

/** Screens an Admin may tick when creating or editing a user of this role. */
export function assignableModules(role: Role): HrmsModule[] {
  return MODULES.filter((module) => module.hasScreen && module.phase === 1 && module.status === "live" && module.roles.includes(role) && module.key !== "notifications");
}

export function lockedModules(role: Role): readonly string[] {
  return LOCKED_MODULES[role] ?? ["notifications"];
}

export function getModule(key: string): HrmsModule | undefined {
  return MODULES.find((m) => m.key === key);
}

/** The ONE place that answers "may this role open this module?". Unknown modules are denied. */
export function canAccessModule(role: Role, key: string): boolean {
  const mod = getModule(key);
  return !!mod && mod.roles.includes(role);
}

/**
 * Role access plus the per-user checklist. `assigned` is null when the account is not restricted.
 * A restricted account opens only the assigned keys, and always the locked modules for its role.
 */
export function canOpenModule(role: Role, key: string, assigned: readonly string[] | null): boolean {
  if (!canAccessModule(role, key)) return false;
  const mod = getModule(key);
  // Sign-in and role checks have no screen, so the module checklist does not apply to them.
  if (mod && !mod.hasScreen) return true;
  if (assigned === null) return true;
  if (lockedModules(role).includes(key)) return true;
  return assigned.includes(key);
}

/** When the list is omitted, every shortcut stays visible (dashboard mock-up). */
export function opensModule(openModules: readonly string[] | undefined, key: string): boolean {
  return openModules === undefined || openModules.includes(key);
}

/** Modules a role may open, optionally only those that have a screen. */
export function modulesForRole(role: Role, opts: { hasScreen?: boolean; phase?: ModulePhase } = {}): HrmsModule[] {
  return MODULES.filter(
    (m) =>
      m.roles.includes(role) &&
      (opts.hasScreen === undefined || m.hasScreen === opts.hasScreen) &&
      (opts.phase === undefined || m.phase === opts.phase),
  );
}

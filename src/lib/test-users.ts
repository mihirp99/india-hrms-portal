import type { Role } from "@/lib/rbac/roles";

/**
 * TEST ACCOUNTS - for development and demos only.
 * They are created by `npm run db:seed`, which refuses to run when NODE_ENV=production.
 * Before real go-live, deactivate every @hrms.test account (see README, "Before go-live").
 */
export const TEST_PASSWORD = "Test@12345";

export const TEST_USERS: ReadonlyArray<{ email: string; name: string; role: Role }> = [
  { email: "superadmin@hrms.test", name: "Test Super Admin", role: "SUPER_ADMIN" },
  { email: "admin@hrms.test", name: "Test Admin", role: "ADMIN" },
  { email: "hr@hrms.test", name: "Test HR", role: "HR" },
  { email: "finance@hrms.test", name: "Test Finance", role: "FINANCE" },
  { email: "manager@hrms.test", name: "Test Manager", role: "REPORTING_MANAGER" },
  { email: "staff@hrms.test", name: "Test Staff", role: "STAFF" },
  { email: "it@hrms.test", name: "Test IT Admin", role: "IT_ADMIN" },
];

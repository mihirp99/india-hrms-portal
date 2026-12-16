/**
 * Audit-trail filters: parsing the page URL and turning dates into time ranges. No database code here,
 * so it is easy to unit test.
 */

export const AUDIT_CATEGORIES = [
  { value: "", label: "Everything" },
  { value: "signin", label: "Sign-ins and sign-outs", prefixes: ["auth.login", "auth.logout"] },
  { value: "password", label: "Password changes", prefixes: ["auth.password", "user.password_reset"] },
  { value: "denied", label: "Access denied", prefixes: ["access.denied"] },
  { value: "users", label: "User management", prefixes: ["user."] },
  { value: "approvals", label: "Approvals", prefixes: ["approval."] },
  { value: "employees", label: "Employee records", prefixes: ["employee."] },
  { value: "org", label: "Organisation masters", prefixes: ["org."] },
  { value: "email", label: "Email", prefixes: ["email."] },
] as const;

export type AuditCategory = (typeof AUDIT_CATEGORIES)[number]["value"];

export interface AuditFilters {
  category: AuditCategory;
  user: string;
  from: string;
  to: string;
  page: number;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value: string): string {
  if (!DATE.test(value)) return "";
  return Number.isNaN(new Date(`${value}T00:00:00+05:30`).getTime()) ? "" : value;
}

export function parseAuditFilters(params: Record<string, string | string[] | undefined>): AuditFilters {
  const one = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const category = one("category");
  const page = Number.parseInt(one("page"), 10);
  return {
    category: AUDIT_CATEGORIES.some((c) => c.value === category) ? (category as AuditCategory) : "",
    user: one("user").trim().slice(0, 100),
    from: validDate(one("from")),
    to: validDate(one("to")),
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

export function categoryPrefixes(category: AuditCategory): readonly string[] {
  const found = AUDIT_CATEGORIES.find((c) => c.value === category);
  return found && "prefixes" in found ? found.prefixes : [];
}

/** Dates typed by the user are India dates: "from" starts at 00:00 IST, "to" includes the whole day. */
export function istDayRange(from: string, to: string): { gte?: Date; lt?: Date } {
  const range: { gte?: Date; lt?: Date } = {};
  if (from) range.gte = new Date(`${from}T00:00:00+05:30`);
  if (to) range.lt = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 24 * 60 * 60 * 1000);
  return range;
}

import { EMPLOYEE_STATUSES, type EmployeeStatus } from "./schema";

/**
 * List filters of the employee page: parsing the URL (never trust the query string) and splitting a search text
 * into words. No database code, so it can be unit tested.
 */

export const EMPLOYEES_PAGE_SIZE = 20;

export interface EmployeeFilters {
  q: string;
  departmentId: string;
  designationId: string;
  locationId: string;
  managerId: string;
  status: EmployeeStatus | "";
  page: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseEmployeeFilters(params: Record<string, string | string[] | undefined>): EmployeeFilters {
  const one = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const uuid = (key: string) => (UUID.test(one(key)) ? one(key).toLowerCase() : "");
  const status = one("status");
  const page = Number.parseInt(one("page"), 10);
  return {
    q: one("q").replace(/\s+/g, " ").trim().slice(0, 100),
    departmentId: uuid("department"),
    designationId: uuid("designation"),
    locationId: uuid("location"),
    managerId: uuid("manager"),
    status: (EMPLOYEE_STATUSES as readonly string[]).includes(status) ? (status as EmployeeStatus) : "",
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 10_000) : 1,
  };
}

/** Words of a search text (at most 6); every word must match somewhere, so "asha pat" finds Asha Patel. */
export function searchTerms(q: string): string[] {
  return q.split(" ").filter(Boolean).slice(0, 6);
}

export function hasActiveFilters(f: EmployeeFilters): boolean {
  return Boolean(f.q || f.departmentId || f.designationId || f.locationId || f.managerId || f.status);
}

export function employeesHref(f: EmployeeFilters, page: number): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.departmentId) p.set("department", f.departmentId);
  if (f.designationId) p.set("designation", f.designationId);
  if (f.locationId) p.set("location", f.locationId);
  if (f.managerId) p.set("manager", f.managerId);
  if (f.status) p.set("status", f.status);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return `/modules/employees${qs ? `?${qs}` : ""}`;
}

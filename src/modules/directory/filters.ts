/** URL filters for the employee directory. Pure, unit tested. */

export const DIRECTORY_PAGE_SIZE = 20;

export interface DirectoryFilters {
  q: string;
  departmentId: string;
  page: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseDirectoryFilters(params: Record<string, string | string[] | undefined>): DirectoryFilters {
  const one = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const page = Number.parseInt(one("page"), 10);
  const department = one("department");
  return {
    q: one("q").replace(/\s+/g, " ").trim().slice(0, 100),
    departmentId: UUID.test(department) ? department.toLowerCase() : "",
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 10_000) : 1,
  };
}

export function hasDirectoryFilters(f: DirectoryFilters): boolean {
  return Boolean(f.q || f.departmentId);
}

export function directoryHref(filters: DirectoryFilters, page: number): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.departmentId) params.set("department", filters.departmentId);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/modules/directory?${qs}` : "/modules/directory";
}

export function searchTerms(q: string): string[] {
  return q.split(" ").filter(Boolean).slice(0, 6);
}

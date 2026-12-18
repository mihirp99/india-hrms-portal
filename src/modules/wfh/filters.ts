import { isIsoDate } from "./rules";

/** URL filters of the "All requests" list. Pure, unit tested. */

export const WFH_PAGE_SIZE = 20;
export const WFH_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;
export type WfhStatusFilter = (typeof WFH_STATUSES)[number];

export interface WfhFilters {
  status: WfhStatusFilter | "";
  q: string;
  from: string;
  to: string;
  page: number;
}

export function parseWfhFilters(params: Record<string, string | string[] | undefined>): WfhFilters {
  const one = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const status = one("status");
  const page = Number.parseInt(one("page"), 10);
  return {
    status: (WFH_STATUSES as readonly string[]).includes(status) ? (status as WfhStatusFilter) : "",
    q: one("q").replace(/\s+/g, " ").trim().slice(0, 100),
    from: isIsoDate(one("from")) ? one("from") : "",
    to: isIsoDate(one("to")) ? one("to") : "",
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 10_000) : 1,
  };
}

export function hasWfhFilters(f: WfhFilters): boolean {
  return Boolean(f.status || f.q || f.from || f.to);
}

export function wfhListHref(filters: WfhFilters, page: number): string {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.q) params.set("q", filters.q);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/modules/wfh/requests?${qs}` : "/modules/wfh/requests";
}

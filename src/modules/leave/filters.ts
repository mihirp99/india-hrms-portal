import { isIsoDate } from "./rules";

/** URL filters of the "All requests" list (never trust the query string). Pure, unit tested. */

export const LEAVE_PAGE_SIZE = 20;
export const LEAVE_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;
export type LeaveStatusFilter = (typeof LEAVE_STATUSES)[number];

export interface LeaveFilters {
  status: LeaveStatusFilter | "";
  typeId: string;
  q: string;
  from: string;
  to: string;
  page: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseLeaveFilters(params: Record<string, string | string[] | undefined>): LeaveFilters {
  const one = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const status = one("status");
  const page = Number.parseInt(one("page"), 10);
  return {
    status: (LEAVE_STATUSES as readonly string[]).includes(status) ? (status as LeaveStatusFilter) : "",
    typeId: UUID.test(one("type")) ? one("type").toLowerCase() : "",
    q: one("q").replace(/\s+/g, " ").trim().slice(0, 100),
    from: isIsoDate(one("from")) ? one("from") : "",
    to: isIsoDate(one("to")) ? one("to") : "",
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 10_000) : 1,
  };
}

export function hasLeaveFilters(f: LeaveFilters): boolean {
  return Boolean(f.status || f.typeId || f.q || f.from || f.to);
}

export function leaveListHref(f: LeaveFilters, page: number): string {
  const p = new URLSearchParams();
  if (f.status) p.set("status", f.status);
  if (f.typeId) p.set("type", f.typeId);
  if (f.q) p.set("q", f.q);
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return `/modules/leave/requests${qs ? `?${qs}` : ""}`;
}

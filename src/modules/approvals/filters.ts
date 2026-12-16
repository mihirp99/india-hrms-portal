/** URL filters and tabs for the approvals pages. No database code, so it is easy to unit test. */

export const APPROVALS_PAGE_SIZE = 20;

export const APPROVAL_TABS = ["todo", "mine", "all"] as const;
export type ApprovalTab = (typeof APPROVAL_TABS)[number];

export const STATUS_FILTERS = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number] | "";

export interface ApprovalFilters {
  tab: ApprovalTab;
  status: StatusFilter;
  type: string;
  q: string;
  page: number;
}

type Params = Record<string, string | string[] | undefined>;

function one(params: Params, key: string): string {
  const v = params[key];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/** `canViewAll` = Admin or HR. Everybody else can never land on the "all" tab, whatever the URL says. */
export function parseApprovalFilters(params: Params, opts: { canViewAll: boolean }): ApprovalFilters {
  const tabParam = one(params, "tab");
  const tab: ApprovalTab = tabParam === "mine" ? "mine" : tabParam === "all" && opts.canViewAll ? "all" : "todo";
  const status = one(params, "status");
  const type = one(params, "type").trim().toLowerCase();
  const page = Number.parseInt(one(params, "page"), 10);
  return {
    tab,
    status: (STATUS_FILTERS as readonly string[]).includes(status) ? (status as StatusFilter) : "",
    type: /^[a-z0-9][a-z0-9_-]{0,49}$/.test(type) ? type : "",
    q: one(params, "q").trim().slice(0, 100),
    page: Number.isFinite(page) && page > 0 && page < 100000 ? page : 1,
  };
}

export function approvalsHref(filters: Partial<ApprovalFilters>, page = 1): string {
  const p = new URLSearchParams();
  if (filters.tab && filters.tab !== "todo") p.set("tab", filters.tab);
  if (filters.status) p.set("status", filters.status);
  if (filters.type) p.set("type", filters.type);
  if (filters.q) p.set("q", filters.q);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return `/modules/approvals${qs ? `?${qs}` : ""}`;
}

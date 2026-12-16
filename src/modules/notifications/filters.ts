/** URL filters for the notifications pages. No database code, so it is easy to unit test. */

export const NOTIFICATIONS_PAGE_SIZE = 20;
export const OUTBOX_PAGE_SIZE = 25;

export type NotificationView = "all" | "unread";

export interface NotificationFilters {
  view: NotificationView;
  page: number;
}

export const EMAIL_STATUSES = ["QUEUED", "SENT", "FAILED", "SKIPPED"] as const;
export type EmailStatusFilter = (typeof EMAIL_STATUSES)[number] | "";

export interface OutboxFilters {
  status: EmailStatusFilter;
  page: number;
}

type Params = Record<string, string | string[] | undefined>;

function one(params: Params, key: string): string {
  const v = params[key];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function pageOf(params: Params): number {
  const page = Number.parseInt(one(params, "page"), 10);
  return Number.isFinite(page) && page > 0 && page < 100000 ? page : 1;
}

export function parseNotificationFilters(params: Params): NotificationFilters {
  return { view: one(params, "view") === "unread" ? "unread" : "all", page: pageOf(params) };
}

export function parseOutboxFilters(params: Params): OutboxFilters {
  const status = one(params, "status");
  return { status: (EMAIL_STATUSES as readonly string[]).includes(status) ? (status as EmailStatusFilter) : "", page: pageOf(params) };
}

export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

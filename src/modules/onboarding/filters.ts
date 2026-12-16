import { ONBOARDING_STATUSES, type OnboardingStatus } from "./rules";

/** Parsing the dashboard's URL (never trust the query string). No database code, so it can be unit tested. */

export const STATUS_VIEWS = ["open", ...ONBOARDING_STATUSES, "all"] as const;
export type StatusView = (typeof STATUS_VIEWS)[number];
export const WHEN_VIEWS = ["any", "week", "30d"] as const;
export type WhenView = (typeof WHEN_VIEWS)[number];

export const STATUS_VIEW_LABELS: Record<StatusView, string> = {
  open: "Open (not started or in progress)",
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  all: "All",
};
export const WHEN_LABELS: Record<WhenView, string> = { any: "Any joining date", week: "Joining this week", "30d": "Joining in the next 30 days" };

export interface OnboardingFilters {
  status: StatusView;
  when: WhenView;
}

export function parseOnboardingFilters(params: Record<string, string | string[] | undefined>): OnboardingFilters {
  const one = (key: string) => {
    const v = params[key];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const status = one("status");
  const when = one("when");
  return {
    status: (STATUS_VIEWS as readonly string[]).includes(status) ? (status as StatusView) : "open",
    when: (WHEN_VIEWS as readonly string[]).includes(when) ? (when as WhenView) : "any",
  };
}

export function statusesFor(view: StatusView): OnboardingStatus[] | null {
  if (view === "all") return null;
  if (view === "open") return ["NOT_STARTED", "IN_PROGRESS"];
  return [view];
}

export function onboardingHref(f: Partial<OnboardingFilters>): string {
  const p = new URLSearchParams();
  if (f.status && f.status !== "open") p.set("status", f.status);
  if (f.when && f.when !== "any") p.set("when", f.when);
  const qs = p.toString();
  return `/modules/onboarding${qs ? `?${qs}` : ""}`;
}

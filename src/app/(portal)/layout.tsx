import type { ReactNode } from "react";
import { after } from "next/server";
import AnnouncementButton from "@/components/AnnouncementButton";
import AppShell, { type NavItem } from "@/components/AppShell";
import HolidayCalendarButton from "@/components/HolidayCalendarButton";
import NotificationBell from "@/components/NotificationBell";
import { requireUser } from "@/lib/auth/dal";
import { ROLE_HOME, ROLE_LABELS } from "@/lib/rbac/roles";
import { countPendingFor } from "@/modules/approvals/service";
import { countUnread } from "@/modules/notifications/service";
import { countMyOpenTasks } from "@/modules/onboarding/queries";
import { maybeSendDueReminders } from "@/modules/onboarding/service";
import { modulesForRole } from "@/modules/registry";
import { companyLogoSrc } from "@/modules/settings/queries";
import { logoutAction } from "../login/actions";

/** A failing counter must never take the whole portal down: show zero and carry on. */
async function safeCount(count: () => Promise<number>): Promise<number> {
  try {
    return await count();
  } catch (error) {
    console.error("[portal layout] count failed:", error instanceof Error ? error.message : "unknown error");
    return 0;
  }
}

/** Every page inside (portal) requires a signed-in user and gets the menu + top bar. */
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const [unread, pendingApprovals, myOnboardingTasks, logoSrc] = await Promise.all([
    safeCount(() => countUnread(user.id)),
    safeCount(() => countPendingFor(user)),
    safeCount(() => countMyOpenTasks(user)),
    companyLogoSrc(),
  ]);
  // Nothing runs on a schedule, so "task is due today" reminders are sent by whoever opens a page first (at most every 10 minutes).
  after(() => maybeSendDueReminders());

  const nav: NavItem[] = [
    { key: "dashboard", label: "My dashboard", href: ROLE_HOME[user.role], status: "live" },
    ...modulesForRole(user.role, { hasScreen: true, phase: 1 }).map((m) => ({
      key: m.key,
      label: m.name,
      href: `/modules/${m.key}`,
      status: m.status,
      ...(m.key === "approvals" && pendingApprovals > 0 ? { badge: pendingApprovals } : {}),
      ...(m.key === "notifications" && unread > 0 ? { badge: unread } : {}),
    })),
    // People outside the Admin/HR onboarding module (a reporting manager, Finance) still reach their own onboarding tasks.
    ...(user.role !== "ADMIN" && user.role !== "HR" && myOnboardingTasks > 0
      ? [{ key: "onboarding-tasks", label: "My onboarding tasks", href: "/modules/onboarding/my-tasks", status: "live" as const, badge: myOnboardingTasks }]
      : []),
  ];

  return (
    <AppShell
      user={{ name: user.name, email: user.email, roleLabel: ROLE_LABELS[user.role] }}
      nav={nav}
      logoutAction={logoutAction}
      topBarExtra={
        <>
          <HolidayCalendarButton />
          <NotificationBell initialUnread={unread} />
          <AnnouncementButton />
        </>
      }
      logoSrc={logoSrc}
    >
      {children}
    </AppShell>
  );
}

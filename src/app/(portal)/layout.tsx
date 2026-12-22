import type { ReactNode } from "react";
import { after } from "next/server";
import AnnouncementButton from "@/components/AnnouncementButton";
import AppShell, { type NavItem } from "@/components/AppShell";
import HolidayCalendarButton from "@/components/HolidayCalendarButton";
import NotificationBell from "@/components/NotificationBell";
import { requireUser } from "@/lib/auth/dal";
import { ROLE_HOME, ROLE_LABELS, type Role } from "@/lib/rbac/roles";
import { countPendingFor } from "@/modules/approvals/service";
import { countUnread } from "@/modules/notifications/service";
import { canManageAttendance } from "@/modules/attendance/rules";
import { countMyOpenTasks } from "@/modules/onboarding/queries";
import { maybeSendDueReminders } from "@/modules/onboarding/service";
import { modulesForRole, type HrmsModule } from "@/modules/registry";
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

/** These stay reachable from a parent menu, or from the header, so they are not top-level sidebar items. */
const NESTED_KEYS = new Set(["regularisation", "approvals", "wfh", "notifications", "holidays", "policies", "documents", "directory"]);

function screenItem(module: HrmsModule, badge?: number): NavItem {
  return {
    key: module.key,
    label: module.name,
    href: `/modules/${module.key}`,
    status: module.status,
    ...(badge && badge > 0 ? { badge } : {}),
  };
}

function buildNav(role: Role, pendingApprovals: number, myOnboardingTasks: number): NavItem[] {
  const screens = modulesForRole(role, { hasScreen: true, phase: 1 });
  const byKey = new Map(screens.map((entry) => [entry.key, entry]));
  const nav: NavItem[] = [{ key: "dashboard", label: "My dashboard", href: ROLE_HOME[role], status: "live" }];

  for (const entry of screens) {
    if (entry.key === "policies") {
      const companyChildren: NavItem[] = [];
      const directory = byKey.get("directory");
      const documents = byKey.get("documents");
      const policies = byKey.get("policies");
      if (directory) companyChildren.push({ key: "directory", label: "Employee Directory", href: "/modules/directory", status: directory.status });
      if (documents) companyChildren.push({ key: "documents", label: "HR Document Library", href: "/modules/documents", status: documents.status });
      if (policies) companyChildren.push({ key: "policies", label: "Policies & Acknowledgement", href: "/modules/policies", status: policies.status });
      if (companyChildren.length > 0) {
        nav.push({
          key: "policies",
          label: "Company Policies",
          href: companyChildren[0].href,
          status: "live",
          children: companyChildren,
        });
      }
      continue;
    }
    if (NESTED_KEYS.has(entry.key)) continue;
    if (entry.key === "attendance") {
      const children: NavItem[] = [
        { key: "attendance-today", label: "Today", href: "/modules/attendance", status: "live" },
        { key: "attendance-history", label: "My History", href: "/modules/attendance/history", status: "live" },
        { key: "attendance-team", label: "Team Today", href: "/modules/attendance/team", status: "live" },
      ];
      const regularisation = byKey.get("regularisation");
      if (regularisation) children.push({ key: "regularisation", label: "Attendance Regularisation", href: "/modules/regularisation", status: regularisation.status });
      if (canManageAttendance(role)) children.push({ key: "attendance-cycle", label: "Cycle settlement", href: "/modules/attendance/cycle", status: "live" });
      nav.push({ key: "attendance", label: "Attendance", href: "/modules/attendance", status: entry.status, children });
      continue;
    }
    if (entry.key === "leave") {
      const children: NavItem[] = [{ key: "leave-mine", label: "My leave", href: "/modules/leave", status: "live" }];
      const approvals = byKey.get("approvals");
      if (approvals) children.push(screenItem(approvals, pendingApprovals));
      const wfh = byKey.get("wfh");
      if (wfh) children.push({ key: "wfh", label: "WFH Requests", href: "/modules/wfh", status: wfh.status });
      nav.push({
        key: "leave",
        label: "Leave Management",
        href: "/modules/leave",
        status: entry.status,
        ...(pendingApprovals > 0 ? { badge: pendingApprovals } : {}),
        children,
      });
      continue;
    }
    nav.push(screenItem(entry));
  }

  // People outside the Admin/HR onboarding module (a reporting manager, Finance) still reach their own onboarding tasks.
  if (role !== "ADMIN" && role !== "HR" && myOnboardingTasks > 0) {
    nav.push({ key: "onboarding-tasks", label: "My onboarding tasks", href: "/modules/onboarding/my-tasks", status: "live", badge: myOnboardingTasks });
  }
  return nav;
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

  const nav = buildNav(user.role, pendingApprovals, myOnboardingTasks);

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

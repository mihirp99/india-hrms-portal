import type { ReactNode } from "react";
import AppShell, { type NavItem } from "@/components/AppShell";
import { requireUser } from "@/lib/auth/dal";
import { ROLE_HOME, ROLE_LABELS } from "@/lib/rbac/roles";
import { modulesForRole } from "@/modules/registry";
import { logoutAction } from "../login/actions";

/** Every page inside (portal) requires a signed-in user and gets the menu + top bar. */
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();

  const nav: NavItem[] = [
    { key: "dashboard", label: "My dashboard", href: ROLE_HOME[user.role], status: "live" },
    ...modulesForRole(user.role, { hasScreen: true, phase: 1 }).map((m) => ({
      key: m.key,
      label: m.name,
      href: `/modules/${m.key}`,
      status: m.status,
    })),
  ];

  return (
    <AppShell user={{ name: user.name, email: user.email, roleLabel: ROLE_LABELS[user.role] }} nav={nav} logoutAction={logoutAction}>
      {children}
    </AppShell>
  );
}

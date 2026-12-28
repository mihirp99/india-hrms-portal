import type { Metadata } from "next";
import AdminDashboardView from "@/components/dashboard/AdminDashboardView";
import { requireRole } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { openModuleKeys } from "@/lib/rbac/access";
import { loadOpsDashboard } from "@/modules/dashboard/queries";

export const metadata: Metadata = { title: "Admin dashboard" };

export default async function AdminDashboardPage() {
  const user = await requireRole("ADMIN", "SUPER_ADMIN");
  const data = await loadOpsDashboard(user);
  const now = new Date();
  const [employees, activeLogins, locked, onboarding] = await Promise.all([
    db.employee.count({ where: { status: { in: ["ACTIVE", "ON_NOTICE"] } } }),
    db.user.count({ where: { status: "ACTIVE" } }),
    db.user.count({ where: { status: "ACTIVE", lockedUntil: { gt: now } } }),
    db.onboarding.count({ where: { status: { in: ["NOT_STARTED", "IN_PROGRESS"] } } }),
  ]);
  return (
    <AdminDashboardView
      variant="admin"
      actorRole={user.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "ADMIN"}
      openModules={openModuleKeys(user)}
      data={{
        ...data,
        kpis: [
          { label: "Employees", value: String(employees), note: "Active and on notice", tone: "dark" },
          { label: "Active logins", value: String(activeLogins), note: "Portal accounts that can sign in", tone: "green" },
          { label: "Sign-in locks", value: String(locked), note: locked ? "Technical Admin (IT) can unlock these" : "No one is locked out", tone: "gold" },
          { label: "Onboarding", value: String(onboarding), note: "Joiners still in progress", tone: "red" },
        ],
      }}
    />
  );
}

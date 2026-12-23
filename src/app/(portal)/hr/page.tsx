import type { Metadata } from "next";
import AdminDashboardView from "@/components/dashboard/AdminDashboardView";
import { requireRole } from "@/lib/auth/dal";
import { openModuleKeys } from "@/lib/rbac/access";
import { loadOpsDashboard } from "@/modules/dashboard/queries";

export const metadata: Metadata = { title: "HR dashboard" };

export default async function HrDashboardPage() {
  const user = await requireRole("HR");
  const data = await loadOpsDashboard(user);
  return <AdminDashboardView data={data} variant="hr" openModules={openModuleKeys(user)} />;
}

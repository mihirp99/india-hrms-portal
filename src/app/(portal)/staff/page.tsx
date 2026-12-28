import type { Metadata } from "next";
import StaffDashboardView from "@/components/dashboard/StaffDashboardView";
import { requireRole } from "@/lib/auth/dal";
import { openModuleKeys } from "@/lib/rbac/access";
import { loadStaffHome } from "@/modules/dashboard/queries";

export const metadata: Metadata = { title: "My dashboard" };

export default async function StaffDashboardPage() {
  const user = await requireRole("STAFF", "REPORTING_MANAGER");
  const data = await loadStaffHome(user);
  return <StaffDashboardView data={data} openModules={openModuleKeys(user)} />;
}

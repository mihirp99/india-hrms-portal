import type { Metadata } from "next";
import StaffDashboardView from "@/components/dashboard/StaffDashboardView";
import { requireRole } from "@/lib/auth/dal";
import { loadStaffHome } from "@/modules/dashboard/queries";

export const metadata: Metadata = { title: "My dashboard" };

export default async function StaffDashboardPage() {
  const user = await requireRole("STAFF");
  const data = await loadStaffHome(user);
  return <StaffDashboardView data={data} />;
}

import type { Metadata } from "next";
import AdminDashboardView from "@/components/dashboard/AdminDashboardView";
import { requireRole } from "@/lib/auth/dal";
import { loadOpsDashboard } from "@/modules/dashboard/queries";

export const metadata: Metadata = { title: "Admin dashboard" };

export default async function AdminDashboardPage() {
  const user = await requireRole("ADMIN");
  const data = await loadOpsDashboard(user);
  return <AdminDashboardView data={data} variant="admin" />;
}

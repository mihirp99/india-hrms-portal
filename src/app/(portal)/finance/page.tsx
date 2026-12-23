import type { Metadata } from "next";
import FinanceDashboardView from "@/components/dashboard/FinanceDashboardView";
import { requireRole } from "@/lib/auth/dal";
import { openModuleKeys } from "@/lib/rbac/access";
import { loadFinanceHome } from "@/modules/dashboard/queries";

export const metadata: Metadata = { title: "Finance dashboard" };

export default async function FinanceDashboardPage() {
  const user = await requireRole("FINANCE");
  const data = await loadFinanceHome(user);
  return <FinanceDashboardView data={data} openModules={openModuleKeys(user)} />;
}

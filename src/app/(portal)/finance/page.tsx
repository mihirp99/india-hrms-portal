import type { Metadata } from "next";
import InfoCards from "@/components/InfoCards";
import RoleDashboard from "@/components/RoleDashboard";
import { requireRole } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Finance dashboard" };

export default async function FinanceDashboardPage() {
  const user = await requireRole("FINANCE");
  return (
    <RoleDashboard
      user={user}
      extra={
        <InfoCards
          heading="What Finance owns"
          cards={[
            { title: "Claims & reimbursements", text: "Review approved claims, then pay or return with a reason. Phase 2 module." },
            { title: "Payroll inputs", text: "Attendance, leave without pay, claims and advances for each payroll period. Phase 2 module." },
            { title: "Privacy by design", text: "Finance sees money-related fields only - not the full HR confidential file." },
          ]}
        />
      }
    />
  );
}

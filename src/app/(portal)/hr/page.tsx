import type { Metadata } from "next";
import InfoCards from "@/components/InfoCards";
import RoleDashboard from "@/components/RoleDashboard";
import { requireRole } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "HR dashboard" };

export default async function HrDashboardPage() {
  const user = await requireRole("HR");
  return (
    <RoleDashboard
      user={user}
      extra={
        <InfoCards
          heading="What HR owns"
          cards={[
            { title: "People records", text: "Employee master, new-joiner creation and Day-1 onboarding." },
            { title: "Time & leave", text: "Holidays, leave policy and approving exceptions." },
            { title: "Policies & documents", text: "Publish policies and HR documents; track acknowledgment." },
          ]}
        />
      }
    />
  );
}

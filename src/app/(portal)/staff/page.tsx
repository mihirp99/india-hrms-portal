import type { Metadata } from "next";
import InfoCards from "@/components/InfoCards";
import RoleDashboard from "@/components/RoleDashboard";
import { requireRole } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "My dashboard" };

export default async function StaffDashboardPage() {
  const user = await requireRole("STAFF");
  return (
    <RoleDashboard
      user={user}
      extra={
        <InfoCards
          heading="What you can do"
          cards={[
            { title: "Attendance", text: "Check in and out each day; request a correction if a punch is wrong." },
            { title: "Leave & WFH", text: "Apply, track approval and see your balance." },
            { title: "Policies & holidays", text: "Read company policies and see the holiday calendar." },
          ]}
        />
      }
    />
  );
}

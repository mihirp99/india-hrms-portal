import type { Metadata } from "next";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AttendanceTodayCard from "@/components/attendance/AttendanceTodayCard";
import { LinkButton } from "@/components/LinkButton";
import { brand } from "@/brand";
import { requireModule } from "@/lib/auth/dal";
import { cycleContaining, istToday } from "@/modules/attendance/rules";
import { canOpenTeamAttendance, getTodayBoard, requireLinkedEmployee } from "@/modules/attendance/queries";
import AttendanceTabs from "./AttendanceTabs";

export const metadata: Metadata = { title: "Attendance" };

export default async function AttendancePage() {
  const user = await requireModule("attendance");
  const showTeam = await canOpenTeamAttendance(user);
  const employee = await requireLinkedEmployee(user.id);
  const cycle = cycleContaining(istToday());

  return (
    <Stack spacing={3}>
      <Box
        sx={{
          p: { xs: 2.5, md: 3 },
          borderRadius: 3,
          background: `linear-gradient(120deg, #fff 0%, ${brand.paper} 45%, #fbe6e7 100%)`,
          border: "1px solid",
          borderColor: "rgba(211,26,34,0.1)",
        }}
      >
        <Typography variant="h4" component="h1" sx={{ fontFamily: "var(--font-heading), Georgia, serif", fontWeight: 700 }}>
          Attendance
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.75, maxWidth: 720 }}>
          Punch with the server clock in India Standard Time. Weekly offs are Sundays and the 2nd and 4th Saturdays. This cycle runs {cycle.label}.
        </Typography>
      </Box>

      <AttendanceTabs active="today" showTeam={showTeam} />

      {!employee ? (
        <Alert severity="warning">
          Your login is not linked to an employee record, so you cannot punch attendance yet. Ask HR to create or link your employee in{" "}
          <LinkButton href="/modules/employees" size="small" variant="text">
            Employee master
          </LinkButton>
          .
        </Alert>
      ) : (
        <AttendanceTodayCard board={await getTodayBoard(employee.id)} variant="full" employeeLabel={`${employee.name} (${employee.code})`} />
      )}

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" } }}>
        <HintCard title="How punching works" text="Check in when you start, take breaks if you leave your desk, and check out when you finish. The portal uses the server clock, not your device time." />
        <HintCard title="Weekly offs & holidays" text="Sundays and the 2nd/4th Saturdays are offs. Company holidays from the Holiday calendar also block punches for that day." />
        <HintCard title="Need a correction?" text="If a punch is wrong or missing, open Attendance regularisation and request a fix for your manager and HR to approve." href="/modules/regularisation" linkLabel="Regularisation" />
      </Box>
    </Stack>
  );
}

function HintCard({ title, text, href, linkLabel }: { title: string; text: string; href?: string; linkLabel?: string }) {
  return (
    <Card sx={{ p: 2.25, height: "100%", bgcolor: "#fff" }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {text}
      </Typography>
      {href && linkLabel && (
        <Box sx={{ mt: 1.25 }}>
          <LinkButton href={href} size="small" color="secondary">
            {linkLabel}
          </LinkButton>
        </Box>
      )}
    </Card>
  );
}

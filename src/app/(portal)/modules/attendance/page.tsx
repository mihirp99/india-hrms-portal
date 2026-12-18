import type { Metadata } from "next";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { canManageAttendance } from "@/modules/attendance/rules";
import { getTodayBoard, requireLinkedEmployee } from "@/modules/attendance/queries";
import AttendanceTabs from "./AttendanceTabs";
import PunchPanel from "./PunchPanel";

export const metadata: Metadata = { title: "Attendance" };

export default async function AttendancePage() {
  const user = await requireModule("attendance");
  const canManage = canManageAttendance(user.role);
  const employee = await requireLinkedEmployee(user.id);

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Attendance
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
          Check in and out with the server clock (India Standard Time). Weekly offs are Sundays and the 2nd and 4th Saturdays. The attendance cycle runs from the 25th to the 24th.
        </Typography>
      </Box>

      <AttendanceTabs active="today" canManage={canManage} />

      {!employee ? (
        <Alert severity="warning">
          Your login is not linked to an employee record, so you cannot punch attendance yet. Ask HR to create or link your employee in{" "}
          <LinkButton href="/modules/employees" size="small" variant="text">
            Employee master
          </LinkButton>
          .
        </Alert>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary">
            Signed in as {employee.name} ({employee.code})
          </Typography>
          <PunchPanel board={await getTodayBoard(employee.id)} />
        </>
      )}
    </Stack>
  );
}

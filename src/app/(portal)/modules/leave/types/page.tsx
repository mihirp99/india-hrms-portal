import type { Metadata } from "next";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import { requireLeaveManager } from "@/modules/leave/access";
import { listLeaveTypes } from "@/modules/leave/queries";
import LeaveTabs from "../LeaveTabs";
import LeaveTypeManager from "../LeaveTypeManager";

export const metadata: Metadata = { title: "Leave types" };

export default async function LeaveTypesPage() {
  await requireLeaveManager();
  const types = await listLeaveTypes();
  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Leave
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
          The kinds of leave your company offers and their rules. The full yearly quota is granted to each employee at the start of the leave year (1 January); someone who joins mid-year gets a pro-rated share.
        </Typography>
      </Box>
      <LeaveTabs showManage />
      <Alert severity="info" variant="outlined">
        Employees can only apply once they have a linked employee record, and only for active leave types that apply to them.
      </Alert>
      <LeaveTypeManager types={types} />
    </Stack>
  );
}

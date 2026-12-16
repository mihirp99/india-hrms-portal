"use client";

import Link from "next/link";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import { EMPLOYEE_TABS, type EmployeeTab } from "./tabs";

export default function EmployeeTabs({ employeeId, active }: { employeeId: string; active: EmployeeTab }) {
  return (
    <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
      <Tabs value={active} aria-label="Employee sections" variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
        {EMPLOYEE_TABS.map((t) => (
          <Tab key={t.value} value={t.value} label={t.label} component={Link} href={t.value === "overview" ? `/modules/employees/${employeeId}` : `/modules/employees/${employeeId}?tab=${t.value}`} />
        ))}
      </Tabs>
    </Box>
  );
}

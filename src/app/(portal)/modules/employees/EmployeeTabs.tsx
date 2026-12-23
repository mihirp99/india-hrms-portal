"use client";

import Link from "next/link";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import { EMPLOYEE_TABS, type EmployeeTab } from "./tabs";

export default function EmployeeTabs({ employeeId, active, hideSensitive = false }: { employeeId: string; active: EmployeeTab; hideSensitive?: boolean }) {
  const tabs = hideSensitive ? EMPLOYEE_TABS.filter((t) => t.value !== "sensitive") : EMPLOYEE_TABS;
  const selected = tabs.some((t) => t.value === active) ? active : "overview";
  return (
    <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
      <Tabs value={selected} aria-label="Employee sections" variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
        {tabs.map((t) => (
          <Tab key={t.value} value={t.value} label={t.label} component={Link} href={t.value === "overview" ? `/modules/employees/${employeeId}` : `/modules/employees/${employeeId}?tab=${t.value}`} />
        ))}
      </Tabs>
    </Box>
  );
}

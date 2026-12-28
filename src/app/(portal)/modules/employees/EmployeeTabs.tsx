"use client";

import Link from "next/link";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import { employeeTabsFor, type EmployeeTab } from "./tabs";

export default function EmployeeTabs({ employeeId, active, hideSensitive = false, hidePersonal = false }: { employeeId: string; active: EmployeeTab; hideSensitive?: boolean; hidePersonal?: boolean }) {
  const tabs = employeeTabsFor({ personal: !hidePersonal, sensitive: !hideSensitive });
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

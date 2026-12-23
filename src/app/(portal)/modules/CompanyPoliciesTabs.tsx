"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";

const TABS = [
  { href: "/modules/directory", label: "Employee Directory" },
  { href: "/modules/policies", label: "Policies & Acknowledgement" },
  { href: "/modules/support-tickets", label: "Support tickets" },
] as const;

/** Shared views under the Company Policies menu. */
export default function CompanyPoliciesTabs() {
  const pathname = usePathname();
  const active = TABS.find((tab) => pathname === tab.href || pathname.startsWith(`${tab.href}/`))?.href ?? "/modules/directory";
  return (
    <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
      <Tabs value={active} aria-label="Company policies" variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
        {TABS.map((tab) => (
          <Tab key={tab.href} value={tab.href} component={Link} href={tab.href} label={tab.label} />
        ))}
      </Tabs>
    </Box>
  );
}

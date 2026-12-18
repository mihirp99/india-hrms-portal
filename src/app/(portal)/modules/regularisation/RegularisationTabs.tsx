"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";

export default function RegularisationTabs({ showManage }: { showManage: boolean }) {
  const pathname = usePathname();
  const active = pathname.startsWith("/modules/regularisation/requests") ? "/modules/regularisation/requests" : "/modules/regularisation";
  return (
    <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
      <Tabs value={active} aria-label="Regularisation views" variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
        <Tab value="/modules/regularisation" component={Link} href="/modules/regularisation" label="My requests" />
        {showManage && <Tab value="/modules/regularisation/requests" component={Link} href="/modules/regularisation/requests" label="All requests" />}
      </Tabs>
    </Box>
  );
}

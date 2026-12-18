"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";

export default function WfhTabs({ showManage, pendingCount = 0 }: { showManage: boolean; pendingCount?: number }) {
  const pathname = usePathname();
  const active = pathname.startsWith("/modules/wfh/requests") ? "/modules/wfh/requests" : "/modules/wfh";
  return (
    <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
      <Tabs value={showManage || active === "/modules/wfh" ? active : "/modules/wfh"} aria-label="Work from home views" variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
        <Tab value="/modules/wfh" component={Link} href="/modules/wfh" label="My requests" />
        {showManage && (
          <Tab
            value="/modules/wfh/requests"
            component={Link}
            href="/modules/wfh/requests"
            label={
              pendingCount > 0 ? (
                <Badge badgeContent={pendingCount} color="primary" max={99} sx={{ "& .MuiBadge-badge": { right: -16, top: 8 } }}>
                  All requests
                </Badge>
              ) : (
                "All requests"
              )
            }
            sx={pendingCount > 0 ? { pr: 4 } : undefined}
          />
        )}
      </Tabs>
    </Box>
  );
}

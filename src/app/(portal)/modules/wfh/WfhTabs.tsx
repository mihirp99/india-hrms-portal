"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";

export default function WfhTabs({ showManage, showTeam = false, pendingCount = 0 }: { showManage: boolean; showTeam?: boolean; pendingCount?: number }) {
  const pathname = usePathname();
  const showList = showManage || showTeam;
  const listLabel = showManage ? "All requests" : "Team requests";
  const active = pathname.startsWith("/modules/wfh/requests") ? "/modules/wfh/requests" : "/modules/wfh";
  return (
    <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
      <Tabs value={showList || active === "/modules/wfh" ? active : "/modules/wfh"} aria-label="Work from home views" variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
        <Tab value="/modules/wfh" component={Link} href="/modules/wfh" label="My requests" />
        {showList && (
          <Tab
            value="/modules/wfh/requests"
            component={Link}
            href="/modules/wfh/requests"
            label={
              pendingCount > 0 ? (
                <Badge badgeContent={pendingCount} color="primary" max={99} sx={{ "& .MuiBadge-badge": { right: -16, top: 8 } }}>
                  {listLabel}
                </Badge>
              ) : (
                listLabel
              )
            }
            sx={pendingCount > 0 ? { pr: 4 } : undefined}
          />
        )}
      </Tabs>
    </Box>
  );
}

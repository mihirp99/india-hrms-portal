"use client";

import Link from "next/link";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";

interface Props {
  active: "todo" | "mine" | "all";
  pendingCount: number;
  showAll: boolean;
}

export default function ApprovalsTabs({ active, pendingCount, showAll }: Props) {
  return (
    <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
      <Tabs value={active} aria-label="Approvals views" variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
        <Tab
          value="todo"
          component={Link}
          href="/modules/approvals"
          label={
            <Badge badgeContent={pendingCount} color="primary" max={99} sx={{ "& .MuiBadge-badge": { right: -16, top: 8 } }}>
              To approve
            </Badge>
          }
          sx={{ pr: pendingCount > 0 ? 4 : 2 }}
        />
        <Tab value="mine" component={Link} href="/modules/approvals?tab=mine" label="My requests" />
        {showAll && <Tab value="all" component={Link} href="/modules/approvals?tab=all" label="All requests" />}
      </Tabs>
    </Box>
  );
}

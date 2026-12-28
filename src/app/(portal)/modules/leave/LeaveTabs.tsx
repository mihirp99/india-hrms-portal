"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";

interface Props {
  showManage: boolean;
  /** Reporting managers see the team calendar and their team's requests. */
  showTeam?: boolean;
  /** Requests waiting for a decision (shown on the Admin / HR "All requests" tab). */
  pendingCount?: number;
}

const MANAGE_TABS = [
  { value: "/modules/leave/calendar", label: "Team calendar" },
  { value: "/modules/leave/requests", label: "All requests" },
  { value: "/modules/leave/balances", label: "Balances" },
  { value: "/modules/leave/types", label: "Leave types" },
] as const;

const TEAM_TABS = [
  { value: "/modules/leave/calendar", label: "Team calendar" },
  { value: "/modules/leave/requests", label: "Team requests" },
] as const;

export default function LeaveTabs({ showManage, showTeam = false, pendingCount = 0 }: Props) {
  const pathname = usePathname();
  const tabs = showManage ? MANAGE_TABS : showTeam ? TEAM_TABS : [];
  const active = tabs.find((t) => pathname === t.value || pathname.startsWith(`${t.value}/`))?.value ?? "/modules/leave";
  return (
    <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
      <Tabs value={active} aria-label="Leave views" variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
        <Tab value="/modules/leave" component={Link} href="/modules/leave" label="My leave" />
        {tabs.map((t) => (
          <Tab
            key={t.value}
            value={t.value}
            component={Link}
            href={t.value}
            label={
              t.value === "/modules/leave/requests" && pendingCount > 0 ? (
                <Badge badgeContent={pendingCount} color="primary" max={99} sx={{ "& .MuiBadge-badge": { right: -16, top: 8 } }}>
                  {t.label}
                </Badge>
              ) : (
                t.label
              )
            }
            sx={t.value === "/modules/leave/requests" && pendingCount > 0 ? { pr: 4 } : undefined}
          />
        ))}
      </Tabs>
    </Box>
  );
}

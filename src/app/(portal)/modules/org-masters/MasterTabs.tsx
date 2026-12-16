"use client";

import Link from "next/link";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import { MASTER_KINDS, MASTER_LABELS, type MasterKind } from "@/modules/org-masters/schema";

export default function MasterTabs({ active, counts }: { active: MasterKind; counts: Record<MasterKind, number> }) {
  return (
    <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
      <Tabs value={active} aria-label="Organisation lists" variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
        {MASTER_KINDS.map((kind) => (
          <Tab
            key={kind}
            value={kind}
            component={Link}
            href={kind === "department" ? "/modules/org-masters" : `/modules/org-masters?tab=${kind}`}
            label={
              <Badge badgeContent={counts[kind]} color="default" showZero max={999} sx={{ "& .MuiBadge-badge": { right: -18, top: 8 } }}>
                {MASTER_LABELS[kind].plural}
              </Badge>
            }
            sx={{ pr: 4 }}
          />
        ))}
      </Tabs>
    </Box>
  );
}

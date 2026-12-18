"use client";

import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import { useRouter } from "next/navigation";
import type { PolicyListFilter } from "@/modules/policies/schema";

export default function PolicyTabs({
  active,
  canManage,
  needsCount,
}: {
  active: PolicyListFilter;
  canManage: boolean;
  needsCount: number;
}) {
  const router = useRouter();

  return (
    <Tabs
      value={active}
      onChange={(_, value: PolicyListFilter) => router.push(value === "all" ? "/modules/policies" : `/modules/policies?filter=${value}`)}
      variant="scrollable"
      allowScrollButtonsMobile
      aria-label="Policy list filters"
    >
      <Tab value="needs" label={needsCount > 0 ? `Needs acknowledgment (${needsCount})` : "Needs acknowledgment"} />
      <Tab value="all" label="All policies" />
      {canManage && <Tab value="manage" label="Manage" />}
    </Tabs>
  );
}

"use client";

import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import { useRouter } from "next/navigation";
import type { DocumentListFilter } from "@/modules/documents/schema";

export default function DocumentTabs({ active, canManage, search }: { active: DocumentListFilter; canManage: boolean; search: string }) {
  const router = useRouter();

  function href(filter: DocumentListFilter) {
    const params = new URLSearchParams();
    if (filter !== "all") params.set("filter", filter);
    if (search) params.set("q", search);
    const qs = params.toString();
    return qs ? `/modules/documents?${qs}` : "/modules/documents";
  }

  return (
    <Tabs
      value={active}
      onChange={(_, value: DocumentListFilter) => router.push(href(value))}
      variant="scrollable"
      allowScrollButtonsMobile
      aria-label="Document list filters"
    >
      <Tab value="all" label="All documents" />
      <Tab value="forms" label="Forms" />
      {canManage && <Tab value="manage" label="Manage" />}
    </Tabs>
  );
}

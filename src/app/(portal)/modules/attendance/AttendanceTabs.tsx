import Stack from "@mui/material/Stack";
import { LinkButton } from "@/components/LinkButton";

const TABS = [
  { href: "/modules/attendance", label: "Today", key: "today" },
  { href: "/modules/attendance/history", label: "My history", key: "history" },
  { href: "/modules/attendance/team", label: "Team today", key: "team" },
  { href: "/modules/attendance/cycle", label: "Cycle settlement", key: "cycle", manage: true },
] as const;

export default function AttendanceTabs({ active, canManage }: { active: (typeof TABS)[number]["key"]; canManage: boolean }) {
  return (
    <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
      {TABS.filter((t) => !("manage" in t && t.manage) || canManage).map((t) => (
        <LinkButton key={t.key} href={t.href} size="small" variant={active === t.key ? "contained" : "outlined"} color={active === t.key ? "primary" : "secondary"}>
          {t.label}
        </LinkButton>
      ))}
    </Stack>
  );
}

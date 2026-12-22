import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import { LinkButton } from "@/components/LinkButton";
import { brand } from "@/brand";

const TABS = [
  { href: "/modules/attendance", label: "Today", key: "today" },
  { href: "/modules/attendance/history", label: "My history", key: "history" },
  { href: "/modules/attendance/team", label: "Team today", key: "team" },
  { href: "/modules/regularisation", label: "Attendance regularisation", key: "regularisation" },
  { href: "/modules/attendance/cycle", label: "Cycle settlement", key: "cycle", manage: true },
] as const;

export default function AttendanceTabs({ active, canManage }: { active: (typeof TABS)[number]["key"]; canManage: boolean }) {
  return (
    <Box
      sx={{
        p: 0.75,
        borderRadius: 999,
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "divider",
        width: "fit-content",
        maxWidth: "100%",
      }}
    >
      <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", gap: 0.5 }}>
        {TABS.filter((t) => !("manage" in t && t.manage) || canManage).map((t) => {
          const selected = active === t.key;
          return (
            <LinkButton
              key={t.key}
              href={t.href}
              size="small"
              variant={selected ? "contained" : "text"}
              color={selected ? "primary" : "secondary"}
              sx={{
                borderRadius: 999,
                px: 1.75,
                fontWeight: selected ? 700 : 500,
                bgcolor: selected ? brand.red : "transparent",
                "&:hover": selected ? undefined : { bgcolor: "action.hover" },
              }}
            >
              {t.label}
            </LinkButton>
          );
        })}
      </Stack>
    </Box>
  );
}

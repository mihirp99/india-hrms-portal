"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import Popover from "@mui/material/Popover";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import CalendarMonth from "@mui/icons-material/CalendarMonth";

interface HolidayItem {
  id: string;
  date: string;
  name: string;
  isOptional: boolean;
}

type LoadState = "idle" | "loading" | "ready" | "error";

function holidayWhen(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

/** Header calendar: upcoming company holidays, with a link to the full holiday calendar. */
export default function HolidayCalendarButton() {
  const router = useRouter();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [items, setItems] = useState<HolidayItem[]>([]);
  const [state, setState] = useState<LoadState>("idle");

  async function load() {
    setState("loading");
    try {
      const res = await fetch("/api/holidays", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { items: HolidayItem[] };
      setItems(data.items);
      setState("ready");
    } catch {
      setState("error");
    }
  }

  function openMenu(event: React.MouseEvent<HTMLElement>) {
    setAnchor(event.currentTarget);
    void load();
  }

  function closeMenu() {
    setAnchor(null);
  }

  return (
    <>
      <IconButton onClick={openMenu} size="small" aria-label="Holiday calendar" aria-haspopup="true" aria-expanded={anchor ? "true" : undefined} color="inherit" sx={{ color: "secondary.main" }}>
        <CalendarMonth fontSize="small" />
      </IconButton>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={closeMenu}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { width: { xs: "calc(100vw - 24px)", sm: 360 }, maxWidth: 400, mt: 1 } } }}
      >
        <Box sx={{ px: 2, py: 1.25 }}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            Holidays
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Upcoming company holidays.
          </Typography>
        </Box>
        <Divider />
        <Box sx={{ maxHeight: 360, overflowY: "auto" }} aria-live="polite">
          {state === "loading" && (
            <Box sx={{ p: 2 }} aria-label="Loading holidays">
              {[0, 1, 2].map((i) => (
                <Box key={i} sx={{ mb: 1.5 }}>
                  <Skeleton width="40%" />
                  <Skeleton width="75%" />
                </Box>
              ))}
            </Box>
          )}
          {state === "error" && (
            <Box sx={{ p: 3, textAlign: "center" }}>
              <Typography sx={{ fontWeight: 600 }}>Could not load holidays.</Typography>
              <Button size="small" onClick={() => void load()} sx={{ mt: 1 }}>
                Try again
              </Button>
            </Box>
          )}
          {state === "ready" && items.length === 0 && (
            <Box sx={{ p: 3, textAlign: "center" }}>
              <Typography sx={{ fontWeight: 600 }}>No upcoming holidays.</Typography>
              <Typography variant="body2" color="text.secondary">
                HR publishes the holiday calendar for the year.
              </Typography>
            </Box>
          )}
          {state === "ready" && items.length > 0 && (
            <List disablePadding>
              {items.map((holiday) => (
                <ListItem key={holiday.id} sx={{ alignItems: "flex-start", gap: 1.5, py: 1.25, px: 2 }}>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {holiday.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {holidayWhen(holiday.date)}
                    </Typography>
                  </Box>
                  {holiday.isOptional && <Chip size="small" variant="outlined" label="Optional" />}
                </ListItem>
              ))}
            </List>
          )}
        </Box>
        <Divider />
        <Box sx={{ p: 1, textAlign: "center" }}>
          <Button
            size="small"
            color="primary"
            onClick={() => {
              closeMenu();
              router.push("/modules/holidays");
            }}
          >
            View holiday calendar
          </Button>
        </Box>
      </Popover>
    </>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import Popover from "@mui/material/Popover";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import Campaign from "@mui/icons-material/Campaign";
import { formatDateTimeIST } from "@/lib/format";

interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  isPinned: boolean;
  publishedAt: string;
}

type LoadState = "idle" | "loading" | "ready" | "error";

/** Header announcements: the latest published company notices. */
export default function AnnouncementButton() {
  const router = useRouter();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [state, setState] = useState<LoadState>("idle");

  async function load() {
    setState("loading");
    try {
      const res = await fetch("/api/announcements", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { items: AnnouncementItem[] };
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
      <IconButton onClick={openMenu} size="small" aria-label="Announcements" aria-haspopup="true" aria-expanded={anchor ? "true" : undefined} color="inherit" sx={{ color: "secondary.main" }}>
        <Campaign fontSize="small" />
      </IconButton>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={closeMenu}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { width: { xs: "calc(100vw - 24px)", sm: 400 }, maxWidth: 420, mt: 1 } } }}
      >
        <Box sx={{ px: 2, py: 1.25 }}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            Announcements
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Latest company notices from HR.
          </Typography>
        </Box>
        <Divider />
        <Box sx={{ maxHeight: 380, overflowY: "auto" }} aria-live="polite">
          {state === "loading" && (
            <Box sx={{ p: 2 }} aria-label="Loading announcements">
              {[0, 1, 2].map((i) => (
                <Box key={i} sx={{ mb: 1.5 }}>
                  <Skeleton width="70%" />
                  <Skeleton width="95%" />
                </Box>
              ))}
            </Box>
          )}
          {state === "error" && (
            <Box sx={{ p: 3, textAlign: "center" }}>
              <Typography sx={{ fontWeight: 600 }}>Could not load announcements.</Typography>
              <Button size="small" onClick={() => void load()} sx={{ mt: 1 }}>
                Try again
              </Button>
            </Box>
          )}
          {state === "ready" && items.length === 0 && (
            <Box sx={{ p: 3, textAlign: "center" }}>
              <Typography sx={{ fontWeight: 600 }}>No announcements yet.</Typography>
              <Typography variant="body2" color="text.secondary">
                Published company notices appear here.
              </Typography>
            </Box>
          )}
          {state === "ready" && items.length > 0 && (
            <List disablePadding>
              {items.map((item) => (
                <ListItemButton
                  key={item.id}
                  onClick={() => {
                    closeMenu();
                    router.push("/modules/announcements");
                  }}
                  sx={{ alignItems: "flex-start", gap: 1.25, py: 1.25 }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {item.title}
                      </Typography>
                      {item.isPinned && <Chip size="small" variant="outlined" label="Pinned" />}
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                      {item.body}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {formatDateTimeIST(item.publishedAt)}
                    </Typography>
                  </Box>
                </ListItemButton>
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
              router.push("/modules/announcements");
            }}
          >
            View all announcements
          </Button>
        </Box>
      </Popover>
    </>
  );
}

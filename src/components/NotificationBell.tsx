"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import Popover from "@mui/material/Popover";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import Notifications from "@mui/icons-material/Notifications";
import NotificationsNone from "@mui/icons-material/NotificationsNone";
import { formatDateTimeIST } from "@/lib/format";
import { isSafeInternalPath } from "@/modules/notifications/links";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/modules/notifications/actions";

interface BellItem {
  id: string;
  title: string;
  body: string;
  linkPath: string | null;
  read: boolean;
  createdAt: string;
}

type LoadState = "idle" | "loading" | "ready" | "error";

const POLL_MS = 60_000;
const visuallyHidden = { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } as const;

/**
 * The bell in the top bar. The unread count arrives from the server with every page (`initialUnread`), the latest
 * five are fetched when the menu opens, and the count is refreshed once a minute while the tab is visible.
 */
export default function NotificationBell({ initialUnread }: { initialUnread: number }) {
  const router = useRouter();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [live, setLive] = useState<{ base: number; value: number }>({ base: initialUnread, value: initialUnread });
  const [items, setItems] = useState<BellItem[]>([]);
  const [state, setState] = useState<LoadState>("idle");
  const [busy, startTransition] = useTransition();
  const openRef = useRef(false);

  // A new page render brings a fresh server count: adopt it (the React-approved "adjust state during render" pattern).
  if (live.base !== initialUnread) setLive({ base: initialUnread, value: initialUnread });
  const unread = live.value;

  const load = useCallback(async (withItems: boolean) => {
    if (withItems) setState((s) => (s === "ready" ? s : "loading"));
    try {
      const res = await fetch(`/api/notifications?limit=${withItems ? 5 : 0}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { unread: number; items: BellItem[] };
      setLive((l) => ({ base: l.base, value: data.unread }));
      if (withItems) {
        setItems(data.items);
        setState("ready");
      }
    } catch {
      if (withItems) setState("error");
    }
  }, []);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") void load(openRef.current);
    };
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);

  function openMenu(event: React.MouseEvent<HTMLElement>) {
    openRef.current = true;
    setAnchor(event.currentTarget);
    void load(true);
  }

  function closeMenu() {
    openRef.current = false;
    setAnchor(null);
  }

  function openItem(item: BellItem) {
    const target = item.linkPath && isSafeInternalPath(item.linkPath) ? item.linkPath : null;
    closeMenu();
    startTransition(async () => {
      if (!item.read) {
        setLive((l) => ({ base: l.base, value: Math.max(0, l.value - 1) }));
        await markNotificationReadAction(item.id);
      }
      if (target) router.push(target);
      else router.push("/modules/notifications");
    });
  }

  function markAll() {
    startTransition(async () => {
      setItems((list) => list.map((n) => ({ ...n, read: true })));
      setLive((l) => ({ base: l.base, value: 0 }));
      await markAllNotificationsReadAction();
    });
  }

  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications, none unread";

  return (
    <>
      <IconButton onClick={openMenu} size="small" aria-label={label} aria-haspopup="true" aria-expanded={anchor ? "true" : undefined} color="inherit" sx={{ color: "secondary.main" }}>
        <Badge badgeContent={unread} max={99} color="primary" overlap="circular">
          {unread > 0 ? <Notifications fontSize="small" /> : <NotificationsNone fontSize="small" />}
        </Badge>
      </IconButton>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={closeMenu}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { width: { xs: "calc(100vw - 24px)", sm: 400 }, maxWidth: 420, mt: 1 } } }}
      >
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1.25 }}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            Notifications
          </Typography>
          <Button size="small" color="secondary" onClick={markAll} disabled={busy || unread === 0}>
            Mark all read
          </Button>
        </Box>
        <Divider />
        <Box sx={{ maxHeight: 380, overflowY: "auto" }} aria-live="polite">
          {state === "loading" && (
            <Box sx={{ p: 2 }} aria-label="Loading notifications">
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
              <Typography sx={{ fontWeight: 600 }}>Could not load notifications.</Typography>
              <Button size="small" onClick={() => void load(true)} sx={{ mt: 1 }}>
                Try again
              </Button>
            </Box>
          )}
          {state === "ready" && items.length === 0 && (
            <Box sx={{ p: 3, textAlign: "center" }}>
              <Typography sx={{ fontWeight: 600 }}>You are all caught up.</Typography>
              <Typography variant="body2" color="text.secondary">
                New alerts about your requests and approvals appear here.
              </Typography>
            </Box>
          )}
          {state === "ready" && items.length > 0 && (
            <List disablePadding>
              {items.map((n) => (
                <ListItemButton key={n.id} onClick={() => openItem(n)} sx={{ alignItems: "flex-start", gap: 1.25, py: 1.25, bgcolor: n.read ? "transparent" : "rgba(211, 26, 34, 0.05)" }}>
                  <Box aria-hidden sx={{ mt: 0.9, width: 8, height: 8, borderRadius: "50%", flexShrink: 0, bgcolor: n.read ? "transparent" : "primary.main" }} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: n.read ? 500 : 700 }}>
                      {!n.read && (
                        <Box component="span" sx={visuallyHidden}>
                          Unread:{" "}
                        </Box>
                      )}
                      {n.title}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                      {n.body}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {formatDateTimeIST(n.createdAt)}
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
              router.push("/modules/notifications");
            }}
          >
            View all notifications
          </Button>
        </Box>
      </Popover>
    </>
  );
}

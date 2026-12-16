"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { formatDateTimeIST } from "@/lib/format";
import { isSafeInternalPath } from "@/modules/notifications/links";
import { markNotificationReadAction } from "@/modules/notifications/actions";

export interface NotificationItemData {
  id: string;
  title: string;
  body: string;
  linkPath: string | null;
  read: boolean;
  createdAt: string;
}

export default function NotificationItem({ item }: { item: NotificationItemData }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const target = item.linkPath && isSafeInternalPath(item.linkPath) ? item.linkPath : null;

  function markRead() {
    startTransition(async () => {
      await markNotificationReadAction(item.id);
    });
  }

  function open() {
    if (!target) return;
    startTransition(async () => {
      if (!item.read) await markNotificationReadAction(item.id);
      router.push(target);
    });
  }

  return (
    <Card sx={{ p: 2, borderLeft: "4px solid", borderLeftColor: item.read ? "divider" : "primary.main", bgcolor: item.read ? "background.paper" : "rgba(211, 26, 34, 0.03)" }}>
      <Box sx={{ display: "flex", gap: 2, flexDirection: { xs: "column", sm: "row" }, justifyContent: "space-between" }}>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: item.read ? 600 : 700 }}>
              {item.title}
            </Typography>
            {!item.read && <Chip label="New" color="primary" size="small" sx={{ height: 20 }} />}
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
            {item.body}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.75, display: "block" }}>
            {formatDateTimeIST(item.createdAt)}
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start", flexShrink: 0 }}>
          {target && (
            <Button size="small" variant="contained" onClick={open} disabled={busy}>
              Open
            </Button>
          )}
          {!item.read && (
            <Button size="small" variant="outlined" color="secondary" onClick={markRead} disabled={busy}>
              Mark read
            </Button>
          )}
        </Box>
      </Box>
    </Card>
  );
}

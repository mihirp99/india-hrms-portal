import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { parseNotificationFilters, NOTIFICATIONS_PAGE_SIZE, type NotificationFilters } from "@/modules/notifications/filters";
import { sanitizeLinkPath } from "@/modules/notifications/links";
import { listNotifications } from "@/modules/notifications/service";
import MarkAllReadButton from "./MarkAllReadButton";
import NotificationItem from "./NotificationItem";

export const metadata: Metadata = { title: "Notifications" };

function href(filters: NotificationFilters, page: number): string {
  const p = new URLSearchParams();
  if (filters.view === "unread") p.set("view", "unread");
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return `/modules/notifications${qs ? `?${qs}` : ""}`;
}

export default async function NotificationsPage({ searchParams }: PageProps<"/modules/notifications">) {
  const user = await requireModule("notifications");
  const filters = parseNotificationFilters(await searchParams);
  const { rows, total, unread, pages, page } = await listNotifications(user.id, filters);

  return (
    <Stack spacing={3} sx={{ maxWidth: 900 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start", justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h4" component="h1">
            Notifications
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 620 }}>
            Alerts about your requests and the approvals waiting for you. Only you can see your own notifications. Times are in India Standard Time.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
          {(user.role === "ADMIN" || user.role === "SUPER_ADMIN") && (
            <LinkButton href="/modules/notifications/outbox" variant="outlined" color="secondary">
              Email outbox
            </LinkButton>
          )}
          <MarkAllReadButton disabled={unread === 0} />
        </Stack>
      </Box>

      <Stack direction="row" spacing={1} component="nav" aria-label="Filter notifications">
        <LinkButton href={href({ view: "all", page: 1 }, 1)} variant={filters.view === "all" ? "contained" : "outlined"} color="secondary" size="small">
          All
        </LinkButton>
        <LinkButton href={href({ view: "unread", page: 1 }, 1)} variant={filters.view === "unread" ? "contained" : "outlined"} color="secondary" size="small">
          Unread ({unread})
        </LinkButton>
      </Stack>

      {rows.length === 0 ? (
        <Card sx={{ p: 5, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 700 }}>{filters.view === "unread" ? "No unread notifications." : "You have no notifications yet."}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {filters.view === "unread" ? "You are all caught up." : "When someone sends you a request to approve, or decides one of yours, it shows up here."}
          </Typography>
        </Card>
      ) : (
        <Stack spacing={1.5} component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
          {rows.map((n) => (
            <Box component="li" key={n.id}>
              <NotificationItem
                item={{ id: n.id, title: n.title, body: n.body, linkPath: sanitizeLinkPath(n.linkPath), read: n.readAt !== null, createdAt: n.createdAt.toISOString() }}
              />
            </Box>
          ))}
        </Stack>
      )}

      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {total === 0 ? "0 notifications" : `Showing ${(page - 1) * NOTIFICATIONS_PAGE_SIZE + 1}-${Math.min(page * NOTIFICATIONS_PAGE_SIZE, total)} of ${total}`}
        </Typography>
        {pages > 1 && (
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <LinkButton href={href(filters, page - 1)} disabled={page <= 1} variant="outlined" color="secondary" size="small">
              Newer
            </LinkButton>
            <Typography variant="body2">
              Page {page} of {pages}
            </Typography>
            <LinkButton href={href(filters, page + 1)} disabled={page >= pages} variant="outlined" color="secondary" size="small">
              Older
            </LinkButton>
          </Stack>
        )}
      </Box>
    </Stack>
  );
}

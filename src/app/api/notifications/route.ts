import { NextResponse } from "next/server";
import { withModule } from "@/lib/auth/api";
import { countUnread, latestNotifications } from "@/modules/notifications/service";
import { sanitizeLinkPath } from "@/modules/notifications/links";

/** The signed-in user's own latest notifications and unread count (used by the bell). Never returns anyone else's. */
export const GET = withModule("notifications", async (user, request) => {
  const raw = Number.parseInt(new URL(request.url).searchParams.get("limit") ?? "5", 10);
  const limit = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 20) : 5;
  const [unread, rows] = await Promise.all([countUnread(user.id), limit > 0 ? latestNotifications(user.id, limit) : Promise.resolve([])]);
  return NextResponse.json(
    {
      unread,
      items: rows.map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, linkPath: sanitizeLinkPath(n.linkPath), read: n.readAt !== null, createdAt: n.createdAt.toISOString() })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});

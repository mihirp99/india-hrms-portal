import { NextResponse } from "next/server";
import { withModule } from "@/lib/auth/api";
import { listPublishedAnnouncements } from "@/modules/announcements/queries";

/** Latest published announcements for the header menu. Hidden notices are not included. */
export const GET = withModule("announcements", async () => {
  const rows = await listPublishedAnnouncements(5);
  return NextResponse.json(
    {
      items: rows.map((item) => ({
        id: item.id,
        title: item.title,
        body: item.body,
        isPinned: item.isPinned,
        publishedAt: (item.publishedAt ?? item.updatedAt).toISOString(),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});

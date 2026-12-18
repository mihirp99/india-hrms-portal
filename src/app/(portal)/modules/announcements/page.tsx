import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { requireModule } from "@/lib/auth/dal";
import { formatDateTimeIST } from "@/lib/format";
import { listAnnouncements } from "@/modules/announcements/queries";
import { canManageAnnouncements } from "@/modules/announcements/schema";
import AnnouncementManager from "./AnnouncementManager";

export const metadata: Metadata = { title: "Announcements" };

export default async function AnnouncementsPage() {
  const user = await requireModule("announcements");
  const canManage = canManageAnnouncements(user.role);
  const items = await listAnnouncements(user.role);

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Announcements
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 700 }}>
          {canManage
            ? "Post company notices for everyone. You can pin a notice, hide it, or delete it. Hidden notices are visible only to Admin and HR."
            : "Company notices from HR. Pinned notices stay at the top."}
        </Typography>
      </Box>
      <AnnouncementManager
        canManage={canManage}
        items={items.map((item) => ({
          id: item.id,
          title: item.title,
          body: item.body,
          isPinned: item.isPinned,
          isPublished: item.isPublished,
          whenLabel: formatDateTimeIST(item.publishedAt ?? item.updatedAt),
          authorName: item.authorName,
        }))}
      />
    </Stack>
  );
}

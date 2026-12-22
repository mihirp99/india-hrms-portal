import "server-only";
import { db } from "@/lib/db";
import { canManageAnnouncements } from "./schema";

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  isPinned: boolean;
  isPublished: boolean;
  publishedAt: Date | null;
  updatedAt: Date;
  authorName: string;
}

export async function listAnnouncements(role: string): Promise<AnnouncementItem[]> {
  const manage = canManageAnnouncements(role);
  const rows = await db.announcement.findMany({
    where: manage ? {} : { isPublished: true },
    orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
    take: 200,
    select: {
      id: true,
      title: true,
      body: true,
      isPinned: true,
      isPublished: true,
      publishedAt: true,
      updatedAt: true,
      createdBy: { select: { name: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    isPinned: r.isPinned,
    isPublished: r.isPublished,
    publishedAt: r.publishedAt,
    updatedAt: r.updatedAt,
    authorName: r.createdBy.name,
  }));
}

/** Published notices for the header menu. Hidden notices stay on the Announcements page for Admin and HR. */
export async function listPublishedAnnouncements(limit = 5): Promise<AnnouncementItem[]> {
  const rows = await db.announcement.findMany({
    where: { isPublished: true },
    orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
    take: limit,
    select: {
      id: true,
      title: true,
      body: true,
      isPinned: true,
      isPublished: true,
      publishedAt: true,
      updatedAt: true,
      createdBy: { select: { name: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    isPinned: r.isPinned,
    isPublished: r.isPublished,
    publishedAt: r.publishedAt,
    updatedAt: r.updatedAt,
    authorName: r.createdBy.name,
  }));
}

export async function listActiveUserIds(): Promise<string[]> {
  const rows = await db.user.findMany({ where: { status: "ACTIVE" }, select: { id: true } });
  return rows.map((r) => r.id);
}

"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { notify } from "@/modules/notifications/service";
import { listActiveUserIds } from "./queries";
import { announcementIdSchema, announcementSchema, canManageAnnouncements } from "./schema";

export interface AnnouncementActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
}

const PAGE = "/modules/announcements";

async function requireManager() {
  const user = await requireModule("announcements");
  if (!canManageAnnouncements(user.role)) return { user, error: "Only HR or an Admin can change announcements." };
  return { user, error: null };
}

export async function saveAnnouncementAction(idInput: string | null, input: unknown): Promise<AnnouncementActionResult> {
  const gate = await requireManager();
  if (gate.error) return { error: gate.error };
  const parsed = announcementSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  const data = parsed.data;
  let existing: { id: string; isPublished: boolean; publishedAt: Date | null } | null = null;
  if (idInput) {
    const checked = announcementIdSchema.safeParse(idInput);
    if (!checked.success) return { error: "Unknown announcement." };
    existing = await db.announcement.findUnique({ where: { id: checked.data }, select: { id: true, isPublished: true, publishedAt: true } });
    if (!existing) return { error: "This announcement no longer exists." };
  }

  const becomingPublished = data.isPublished && !existing?.isPublished;
  const publishedAt = data.isPublished ? (existing?.publishedAt && existing.isPublished ? existing.publishedAt : new Date()) : existing?.publishedAt ?? null;

  const saved = existing
    ? await db.announcement.update({
        where: { id: existing.id },
        data: { title: data.title, body: data.body, isPinned: data.isPinned, isPublished: data.isPublished, publishedAt, updatedById: gate.user.id },
        select: { id: true, title: true },
      })
    : await db.announcement.create({
        data: {
          title: data.title,
          body: data.body,
          isPinned: data.isPinned,
          isPublished: data.isPublished,
          publishedAt: data.isPublished ? new Date() : null,
          createdById: gate.user.id,
        },
        select: { id: true, title: true },
      });

  await logAudit({
    userId: gate.user.id,
    action: existing ? "announcement.updated" : "announcement.created",
    entity: "announcement",
    entityId: saved.id,
    detail: { isPinned: data.isPinned, isPublished: data.isPublished },
  });

  if (becomingPublished || (!existing && data.isPublished)) {
    const userIds = (await listActiveUserIds()).filter((id) => id !== gate.user.id);
    if (userIds.length > 0) {
      await notify({
        userIds,
        type: "announcement.published",
        title: "New announcement",
        body: saved.title,
        linkPath: PAGE,
      });
    }
  }

  revalidatePath(PAGE);
  return { ok: true, message: existing ? "Announcement saved." : data.isPublished ? "Announcement published." : "Announcement saved as hidden." };
}

export async function deleteAnnouncementAction(idInput: string): Promise<AnnouncementActionResult> {
  const gate = await requireManager();
  if (gate.error) return { error: gate.error };
  const checked = announcementIdSchema.safeParse(idInput);
  if (!checked.success) return { error: "Unknown announcement." };
  const existing = await db.announcement.findUnique({ where: { id: checked.data }, select: { id: true } });
  if (!existing) return { error: "This announcement no longer exists." };
  await db.announcement.delete({ where: { id: existing.id } });
  await logAudit({ userId: gate.user.id, action: "announcement.deleted", entity: "announcement", entityId: existing.id });
  revalidatePath(PAGE);
  return { ok: true, message: "Announcement deleted." };
}

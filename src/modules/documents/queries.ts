import "server-only";

import { db } from "@/lib/db";
import { canManageDocuments, canViewDocument, rolesWhoCanDownload } from "./rules";
import { CATEGORY_LABELS, formatByteSize, VISIBILITY_LABELS, type DocumentCategory, type DocumentVisibility } from "./schema";

export interface DocumentListItem {
  id: string;
  title: string;
  description: string | null;
  category: DocumentCategory;
  categoryLabel: string;
  visibility: DocumentVisibility;
  visibilityLabel: string;
  isActive: boolean;
  originalFileName: string;
  byteSizeLabel: string;
  updatedAt: string;
}

export async function listDocumentsForUser(
  user: { role: string },
  opts: { filter: "all" | "forms" | "manage"; search: string },
): Promise<DocumentListItem[]> {
  const canManage = canManageDocuments(user.role);
  const rows = await db.hrDocument.findMany({
    where: {
      ...(canManage ? {} : { isActive: true }),
      ...(opts.filter === "forms" ? { category: "FORM" } : {}),
      ...(opts.search
        ? {
            OR: [
              { title: { contains: opts.search, mode: "insensitive" } },
              { description: { contains: opts.search, mode: "insensitive" } },
              { originalFileName: { contains: opts.search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ isActive: "desc" }, { title: "asc" }],
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      visibility: true,
      isActive: true,
      originalFileName: true,
      byteSize: true,
      updatedAt: true,
    },
  });

  return rows
    .filter((row) => canViewDocument(user.role, row.visibility, row.isActive))
    .map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      category: row.category,
      categoryLabel: CATEGORY_LABELS[row.category],
      visibility: row.visibility,
      visibilityLabel: VISIBILITY_LABELS[row.visibility],
      isActive: row.isActive,
      originalFileName: row.originalFileName,
      byteSizeLabel: formatByteSize(row.byteSize),
      updatedAt: row.updatedAt.toISOString(),
    }));
}

export async function getDocumentForFile(
  id: string,
  user: { role: string },
): Promise<{
  id: string;
  title: string;
  originalFileName: string;
  storedFileName: string;
  contentType: string;
  visibility: DocumentVisibility;
  isActive: boolean;
} | null> {
  const row = await db.hrDocument.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      originalFileName: true,
      storedFileName: true,
      contentType: true,
      visibility: true,
      isActive: true,
    },
  });
  if (!row) return null;
  if (!canViewDocument(user.role, row.visibility, row.isActive)) return null;
  return row;
}

export async function listActiveUserIdsWhoCanDownload(visibility: DocumentVisibility): Promise<string[]> {
  const roles = rolesWhoCanDownload(visibility);
  const rows = await db.user.findMany({
    where: { status: "ACTIVE", role: { in: roles } },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

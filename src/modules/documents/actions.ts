"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { notify } from "@/modules/notifications/service";
import { canManageDocuments } from "./rules";
import { listActiveUserIdsWhoCanDownload } from "./queries";
import {
  DOCUMENT_MAX_BYTES,
  contentTypeForFileName,
  documentIdSchema,
  documentInputSchema,
  storedFileNameFor,
  validateDocumentUpload,
} from "./schema";
import { deleteDocumentFile, saveDocumentFile } from "./storage";

export interface DocumentActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
  documentId?: string;
}

const PAGE = "/modules/documents";

function requireManager(role: string): string | null {
  if (!canManageDocuments(role)) return "Only HR or an Admin can change the document library.";
  return null;
}

async function readUpload(formData: FormData): Promise<{ fileName: string; buffer: Buffer } | { error: string }> {
  const file = formData.get("file");
  if (!(file instanceof File)) return { error: "Choose a file to upload." };
  const buffer = Buffer.from(await file.arrayBuffer());
  const uploadError = validateDocumentUpload({ fileName: file.name || "file", byteSize: buffer.length, bytes: buffer });
  if (uploadError) return { error: uploadError };
  if (buffer.length > DOCUMENT_MAX_BYTES) return { error: "The file is too large. Use a file of 10 MB or less." };
  return { fileName: file.name.trim().slice(0, 200), buffer };
}

export async function createDocumentAction(formData: FormData): Promise<DocumentActionResult> {
  const user = await requireModule("documents");
  const denied = requireManager(user.role);
  if (denied) return { error: denied };

  const parsed = documentInputSchema.safeParse({
    title: formData.get("title") ?? "",
    description: formData.get("description") ?? "",
    category: formData.get("category") ?? "",
    visibility: formData.get("visibility") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  const upload = await readUpload(formData);
  if ("error" in upload) return { error: upload.error };

  const id = randomUUID();
  const storedFileName = storedFileNameFor(id, upload.fileName);
  const contentType = contentTypeForFileName(upload.fileName);
  if (!contentType) return { error: "Use a PDF, Word (.doc/.docx) or Excel (.xls/.xlsx) file." };

  await saveDocumentFile(storedFileName, upload.buffer);

  try {
    await db.hrDocument.create({
      data: {
        id,
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        visibility: parsed.data.visibility,
        originalFileName: upload.fileName,
        storedFileName,
        contentType,
        byteSize: upload.buffer.length,
        createdById: user.id,
        updatedById: user.id,
      },
    });
  } catch (error) {
    await deleteDocumentFile(storedFileName);
    throw error;
  }

  await logAudit({
    userId: user.id,
    action: "document.created",
    entity: "hr_document",
    entityId: id,
    detail: { title: parsed.data.title, category: parsed.data.category, visibility: parsed.data.visibility, byteSize: upload.buffer.length },
  });

  const recipientIds = (await listActiveUserIdsWhoCanDownload(parsed.data.visibility)).filter((uid) => uid !== user.id);
  if (recipientIds.length > 0) {
    await notify({
      userIds: recipientIds,
      type: "document.uploaded",
      title: "New HR document",
      body: `"${parsed.data.title}" is now in the document library.`,
      linkPath: "/modules/documents",
      email: false,
    });
  }

  revalidatePath(PAGE);
  return { ok: true, message: "Document uploaded.", documentId: id };
}

export async function updateDocumentAction(documentIdInput: string, input: unknown): Promise<DocumentActionResult> {
  const user = await requireModule("documents");
  const denied = requireManager(user.role);
  if (denied) return { error: denied };

  const id = documentIdSchema.safeParse(documentIdInput);
  if (!id.success) return { error: "Unknown document." };
  const parsed = documentInputSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  const existing = await db.hrDocument.findUnique({ where: { id: id.data }, select: { id: true } });
  if (!existing) return { error: "This document no longer exists." };

  await db.hrDocument.update({
    where: { id: existing.id },
    data: {
      title: parsed.data.title,
      description: parsed.data.description,
      category: parsed.data.category,
      visibility: parsed.data.visibility,
      updatedById: user.id,
    },
  });

  await logAudit({
    userId: user.id,
    action: "document.updated",
    entity: "hr_document",
    entityId: existing.id,
    detail: { title: parsed.data.title, category: parsed.data.category, visibility: parsed.data.visibility },
  });

  revalidatePath(PAGE);
  return { ok: true, message: "Document details saved.", documentId: existing.id };
}

export async function replaceDocumentFileAction(documentIdInput: string, formData: FormData): Promise<DocumentActionResult> {
  const user = await requireModule("documents");
  const denied = requireManager(user.role);
  if (denied) return { error: denied };

  const id = documentIdSchema.safeParse(documentIdInput);
  if (!id.success) return { error: "Unknown document." };

  const existing = await db.hrDocument.findUnique({
    where: { id: id.data },
    select: { id: true, title: true, storedFileName: true },
  });
  if (!existing) return { error: "This document no longer exists." };

  const upload = await readUpload(formData);
  if ("error" in upload) return { error: upload.error };

  const storedFileName = storedFileNameFor(existing.id, upload.fileName);
  const contentType = contentTypeForFileName(upload.fileName);
  if (!contentType) return { error: "Use a PDF, Word (.doc/.docx) or Excel (.xls/.xlsx) file." };

  await saveDocumentFile(storedFileName, upload.buffer);
  if (existing.storedFileName !== storedFileName) await deleteDocumentFile(existing.storedFileName);

  await db.hrDocument.update({
    where: { id: existing.id },
    data: {
      originalFileName: upload.fileName,
      storedFileName,
      contentType,
      byteSize: upload.buffer.length,
      updatedById: user.id,
    },
  });

  await logAudit({
    userId: user.id,
    action: "document.file.replaced",
    entity: "hr_document",
    entityId: existing.id,
    detail: { title: existing.title, byteSize: upload.buffer.length },
  });

  revalidatePath(PAGE);
  return { ok: true, message: "File replaced.", documentId: existing.id };
}

export async function setDocumentActiveAction(documentIdInput: string, isActive: boolean): Promise<DocumentActionResult> {
  const user = await requireModule("documents");
  const denied = requireManager(user.role);
  if (denied) return { error: denied };

  const id = documentIdSchema.safeParse(documentIdInput);
  if (!id.success) return { error: "Unknown document." };

  const existing = await db.hrDocument.findUnique({ where: { id: id.data }, select: { id: true, title: true, isActive: true } });
  if (!existing) return { error: "This document no longer exists." };
  if (existing.isActive === isActive) {
    return { ok: true, message: isActive ? "Document is already visible." : "Document is already hidden.", documentId: existing.id };
  }

  await db.hrDocument.update({ where: { id: existing.id }, data: { isActive, updatedById: user.id } });
  await logAudit({
    userId: user.id,
    action: isActive ? "document.activated" : "document.deactivated",
    entity: "hr_document",
    entityId: existing.id,
    detail: { title: existing.title },
  });

  revalidatePath(PAGE);
  return {
    ok: true,
    message: isActive ? "Document is visible again." : "Document hidden. People who are not Admin or HR can no longer download it.",
    documentId: existing.id,
  };
}

export async function deleteDocumentAction(documentIdInput: string): Promise<DocumentActionResult> {
  const user = await requireModule("documents");
  const denied = requireManager(user.role);
  if (denied) return { error: denied };

  const id = documentIdSchema.safeParse(documentIdInput);
  if (!id.success) return { error: "Unknown document." };

  const existing = await db.hrDocument.findUnique({
    where: { id: id.data },
    select: { id: true, title: true, storedFileName: true },
  });
  if (!existing) return { error: "This document no longer exists." };

  await db.hrDocument.delete({ where: { id: existing.id } });
  await deleteDocumentFile(existing.storedFileName);

  await logAudit({
    userId: user.id,
    action: "document.deleted",
    entity: "hr_document",
    entityId: existing.id,
    detail: { title: existing.title },
  });

  revalidatePath(PAGE);
  return { ok: true, message: "Document deleted." };
}

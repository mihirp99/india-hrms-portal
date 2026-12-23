import "server-only";

import { randomUUID } from "node:crypto";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/dal";
import { canEditOwnContact, canOpenProfileDocument, contentTypeForProfileFile, isProfileDocumentKind, storedProfileFileName, validateProfileUpload, type ProfileDocumentKind } from "./rules";
import { deleteProfileDocumentFile, saveProfileDocumentFile } from "./storage";
import { viewerEmployeeId } from "./queries";
import { maybeNotifyOnboardingProgress } from "@/modules/onboarding/progress";

export async function saveOwnProfileDocument(user: CurrentUser, kindValue: unknown, file: File | null): Promise<{ error?: string; message?: string }> {
  if (!isProfileDocumentKind(kindValue)) return { error: "Choose PAN, Aadhaar or UAN." };
  if (user.role === "SUPER_ADMIN") return { error: "Super Admin cannot view or change statutory documents." };
  const employee = await db.employee.findUnique({ where: { userId: user.id }, select: { id: true, status: true } });
  if (!employee) return { error: "Your login is not linked to an employee record. Ask HR to link it." };
  if (!canEditOwnContact(employee.status)) return { error: "This profile can no longer be edited. Ask HR if a document needs to change." };
  if (!file) return { error: "Choose a file to upload." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const problem = validateProfileUpload({ fileName: file.name, contentType: file.type, byteSize: file.size, bytes });
  if (problem) return { error: problem };

  const contentType = contentTypeForProfileFile(file.name);
  if (!contentType) return { error: "Use a PDF, JPG, JPEG or PNG file." };

  const existing = await db.employeeProfileDocument.findUnique({
    where: { employeeId_kind: { employeeId: employee.id, kind: kindValue } },
    select: { id: true, storedName: true },
  });
  const id = existing?.id ?? randomUUID();
  const storedName = storedProfileFileName(id, file.name);
  await saveProfileDocumentFile(storedName, Buffer.from(bytes));

  try {
    await db.employeeProfileDocument.upsert({
      where: { employeeId_kind: { employeeId: employee.id, kind: kindValue } },
      create: {
        id,
        employeeId: employee.id,
        kind: kindValue,
        originalName: file.name.slice(0, 180),
        storedName,
        contentType,
        byteSize: file.size,
        uploadedById: user.id,
      },
      update: {
        originalName: file.name.slice(0, 180),
        storedName,
        contentType,
        byteSize: file.size,
        uploadedById: user.id,
      },
    });
  } catch (error) {
    await deleteProfileDocumentFile(storedName);
    throw error;
  }

  if (existing && existing.storedName !== storedName) await deleteProfileDocumentFile(existing.storedName);

  await logAudit({
    userId: user.id,
    action: existing ? "profile.document_replaced" : "profile.document_uploaded",
    entity: "employee",
    entityId: employee.id,
    detail: { kind: kindValue },
  });
  await maybeNotifyOnboardingProgress(user.id);
  return { message: existing ? "The document was replaced." : "The document was uploaded." };
}

export async function documentAccess(user: CurrentUser, documentEmployeeId: string): Promise<boolean> {
  const ownId = await viewerEmployeeId(user.id);
  return canOpenProfileDocument({ role: user.role, viewerEmployeeId: ownId, documentEmployeeId });
}

export async function auditDocumentOpen(user: CurrentUser, employeeId: string, kind: ProfileDocumentKind, download: boolean) {
  await logAudit({
    userId: user.id,
    action: download ? "profile.document_downloaded" : "profile.document_previewed",
    entity: "employee",
    entityId: employeeId,
    detail: { kind },
  });
}

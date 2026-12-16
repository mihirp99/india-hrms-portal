"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { deleteBlockedReason, MASTER_LABELS, masterIdSchema, masterKindSchema, schemaFor, type MasterKind } from "./schema";

/** Admin and HR only: every action starts with requireModule("org-masters"), which the registry limits to those roles. */

export interface MasterActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
}

const PAGE = "/modules/org-masters";

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

// Prisma's delegates have different types per model, so the three tables are reached through small typed adapters.
const adapters = {
  department: {
    find: (id: string) => db.department.findUnique({ where: { id }, select: { id: true, name: true, isActive: true } }),
    clash: (name: string, code: string | null, excludeId?: string) =>
      db.department.findFirst({
        where: { id: excludeId ? { not: excludeId } : undefined, OR: [{ name: { equals: name, mode: "insensitive" } }, ...(code ? [{ code: { equals: code, mode: "insensitive" as const } }] : [])] },
        select: { name: true, code: true },
      }),
    used: (id: string) => db.employee.count({ where: { departmentId: id } }),
    create: (data: Record<string, unknown>) => db.department.create({ data: data as { name: string; code: string }, select: { id: true } }),
    update: (id: string, data: Record<string, unknown>) => db.department.update({ where: { id }, data: data as { name?: string; code?: string; isActive?: boolean }, select: { id: true } }),
    remove: (id: string) => db.department.delete({ where: { id } }),
  },
  designation: {
    find: (id: string) => db.designation.findUnique({ where: { id }, select: { id: true, name: true, isActive: true } }),
    clash: (name: string, code: string | null, excludeId?: string) =>
      db.designation.findFirst({
        where: { id: excludeId ? { not: excludeId } : undefined, OR: [{ name: { equals: name, mode: "insensitive" } }, ...(code ? [{ code: { equals: code, mode: "insensitive" as const } }] : [])] },
        select: { name: true, code: true },
      }),
    used: (id: string) => db.employee.count({ where: { designationId: id } }),
    create: (data: Record<string, unknown>) => db.designation.create({ data: data as { name: string; code: string }, select: { id: true } }),
    update: (id: string, data: Record<string, unknown>) => db.designation.update({ where: { id }, data: data as { name?: string; code?: string; isActive?: boolean }, select: { id: true } }),
    remove: (id: string) => db.designation.delete({ where: { id } }),
  },
  location: {
    find: (id: string) => db.location.findUnique({ where: { id }, select: { id: true, name: true, isActive: true } }),
    clash: (name: string, _code: string | null, excludeId?: string) =>
      db.location.findFirst({ where: { id: excludeId ? { not: excludeId } : undefined, name: { equals: name, mode: "insensitive" } }, select: { name: true } }),
    used: (id: string) => db.employee.count({ where: { locationId: id } }),
    create: (data: Record<string, unknown>) => db.location.create({ data: data as { name: string; address?: string | null }, select: { id: true } }),
    update: (id: string, data: Record<string, unknown>) => db.location.update({ where: { id }, data: data as { name?: string; address?: string | null; isActive?: boolean }, select: { id: true } }),
    remove: (id: string) => db.location.delete({ where: { id } }),
  },
} as const;

function clashMessage(kind: MasterKind, name: string, existing: { name: string; code?: string }, wantedCode: string | null): string {
  const label = MASTER_LABELS[kind].singular.toLowerCase();
  if (existing.name.toLowerCase() === name.toLowerCase()) return `A ${label} named "${existing.name}" already exists.`;
  return `The code ${wantedCode ?? existing.code} is already used by another ${label}.`;
}

/** Creates (no id) or edits (id) a department, designation or location. */
export async function saveMasterAction(kindInput: string, idInput: string | null, formData: FormData): Promise<MasterActionResult> {
  const user = await requireModule("org-masters");
  const kind = masterKindSchema.safeParse(kindInput);
  if (!kind.success) return { error: "Unknown list." };
  const label = MASTER_LABELS[kind.data].singular;

  const parsed = schemaFor(kind.data).safeParse({
    name: formData.get("name") ?? "",
    code: formData.get("code") ?? "",
    address: formData.get("address") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  const data = parsed.data as { name: string; code?: string; address?: string | null };

  const adapter = adapters[kind.data];
  let id: string | null = null;
  if (idInput) {
    const checked = masterIdSchema.safeParse(idInput);
    if (!checked.success) return { error: "Unknown record." };
    if (!(await adapter.find(checked.data))) return { error: `This ${label.toLowerCase()} no longer exists.` };
    id = checked.data;
  }

  const clash = await adapter.clash(data.name, data.code ?? null, id ?? undefined);
  if (clash) return { error: clashMessage(kind.data, data.name, clash as { name: string; code?: string }, data.code ?? null) };

  try {
    const saved = id ? await adapter.update(id, data) : await adapter.create(data);
    await logAudit({
      userId: user.id,
      action: `org.${kind.data}.${id ? "updated" : "created"}`,
      entity: kind.data,
      entityId: saved.id,
      detail: { name: data.name, ...(data.code ? { code: data.code } : {}) },
    });
    revalidatePath(PAGE);
    return { ok: true, message: `${label} ${id ? "saved" : "added"}.` };
  } catch (error) {
    if (isUniqueViolation(error)) return { error: `That ${label.toLowerCase()} name or code is already in use.` };
    throw error;
  }
}

export async function setMasterActiveAction(kindInput: string, idInput: string, active: boolean): Promise<MasterActionResult> {
  const user = await requireModule("org-masters");
  const kind = masterKindSchema.safeParse(kindInput);
  const id = masterIdSchema.safeParse(idInput);
  if (!kind.success || !id.success) return { error: "Unknown record." };
  const adapter = adapters[kind.data];
  const existing = await adapter.find(id.data);
  if (!existing) return { error: "This record no longer exists." };
  if (existing.isActive === active) return { ok: true, message: `${existing.name} is already ${active ? "active" : "inactive"}.` };

  await adapter.update(id.data, { isActive: active });
  await logAudit({ userId: user.id, action: `org.${kind.data}.${active ? "activated" : "deactivated"}`, entity: kind.data, entityId: id.data, detail: { name: existing.name } });
  revalidatePath(PAGE);
  return { ok: true, message: `${existing.name} is now ${active ? "active" : "inactive"}.` };
}

export async function deleteMasterAction(kindInput: string, idInput: string): Promise<MasterActionResult> {
  const user = await requireModule("org-masters");
  const kind = masterKindSchema.safeParse(kindInput);
  const id = masterIdSchema.safeParse(idInput);
  if (!kind.success || !id.success) return { error: "Unknown record." };
  const adapter = adapters[kind.data];
  const existing = await adapter.find(id.data);
  if (!existing) return { error: "This record no longer exists." };

  const blocked = deleteBlockedReason(kind.data, await adapter.used(id.data));
  if (blocked) return { error: blocked };

  try {
    await adapter.remove(id.data);
  } catch (error) {
    // A foreign key (Restrict) still protects the data if someone attached an employee a moment ago.
    if (typeof error === "object" && error !== null && (error as { code?: string }).code === "P2003") return { error: deleteBlockedReason(kind.data, 1) ?? "This record is in use." };
    throw error;
  }
  await logAudit({ userId: user.id, action: `org.${kind.data}.deleted`, entity: kind.data, entityId: id.data, detail: { name: existing.name } });
  revalidatePath(PAGE);
  return { ok: true, message: `${existing.name} was deleted.` };
}

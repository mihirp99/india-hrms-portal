"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { holidayIdSchema, holidaySchema } from "./schema";

/** Everybody may read the calendar; only Admin and HR may change it. Every action starts with requireModule("holidays"). */

export interface HolidayActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
}

const PAGE = "/modules/holidays";

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

export async function saveHolidayAction(idInput: string | null, input: unknown): Promise<HolidayActionResult> {
  const user = await requireModule("holidays");
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN" && user.role !== "HR") return { error: "Only HR or an Admin can change the holiday calendar." };
  const parsed = holidaySchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  const date = new Date(`${parsed.data.date}T00:00:00Z`);

  let id: string | null = null;
  if (idInput) {
    const checked = holidayIdSchema.safeParse(idInput);
    if (!checked.success) return { error: "Unknown holiday." };
    if (!(await db.holiday.findUnique({ where: { id: checked.data }, select: { id: true } }))) return { error: "This holiday no longer exists." };
    id = checked.data;
  }

  try {
    const data = { date, name: parsed.data.name, isOptional: parsed.data.isOptional };
    const saved = id ? await db.holiday.update({ where: { id }, data, select: { id: true } }) : await db.holiday.create({ data, select: { id: true } });
    await logAudit({ userId: user.id, action: id ? "holiday.updated" : "holiday.created", entity: "holiday", entityId: saved.id, detail: { date: parsed.data.date, isOptional: parsed.data.isOptional } });
    revalidatePath(PAGE);
    revalidatePath("/modules/leave", "layout");
    return { ok: true, message: id ? "Holiday saved." : "Holiday added." };
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "There is already a holiday on that date. Edit it instead." };
    throw error;
  }
}

export async function deleteHolidayAction(idInput: string): Promise<HolidayActionResult> {
  const user = await requireModule("holidays");
  if (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN" && user.role !== "HR") return { error: "Only HR or an Admin can change the holiday calendar." };
  const id = holidayIdSchema.safeParse(idInput);
  if (!id.success) return { error: "Unknown holiday." };
  const existing = await db.holiday.findUnique({ where: { id: id.data }, select: { id: true, date: true } });
  if (!existing) return { error: "This holiday no longer exists." };
  await db.holiday.delete({ where: { id: existing.id } });
  await logAudit({ userId: user.id, action: "holiday.deleted", entity: "holiday", entityId: existing.id, detail: { date: existing.date.toISOString().slice(0, 10) } });
  revalidatePath(PAGE);
  revalidatePath("/modules/leave", "layout");
  return { ok: true, message: "Holiday deleted." };
}

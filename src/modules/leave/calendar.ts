import "server-only";
import { db } from "@/lib/db";
import { WEEKLY_OFF_DAYS, dbDateToIso, isoToDbDate } from "./rules";

/**
 * THE ONE PLACE Leave management reads holidays and weekly offs from.
 *
 * Holidays come from the `holidays` table (module `holidays`, owner Vaibhav; the interim screen is described in
 * docs/HANDOFF_HOLIDAYS.md). Weekly offs come from WEEKLY_OFF_DAYS (rules.ts), which the Company settings module
 * will own later. If either source changes shape, only this file has to change.
 */

export interface HolidayInfo {
  date: string;
  name: string;
  isOptional: boolean;
}

export async function getHolidays(from: string, to: string): Promise<HolidayInfo[]> {
  const rows = await db.holiday.findMany({ where: { date: { gte: isoToDbDate(from), lte: isoToDbDate(to) } }, orderBy: { date: "asc" }, select: { date: true, name: true, isOptional: true } });
  return rows.map((r) => ({ date: dbDateToIso(r.date), name: r.name, isOptional: r.isOptional }));
}

/** Days that are a day off for everybody (optional holidays are not), used when counting leave days. */
export async function getOffDays(from: string, to: string): Promise<Set<string>> {
  return new Set((await getHolidays(from, to)).filter((h) => !h.isOptional).map((h) => h.date));
}

export function getWeeklyOffs(): readonly number[] {
  return WEEKLY_OFF_DAYS;
}

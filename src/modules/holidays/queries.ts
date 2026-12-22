import "server-only";
import { db } from "@/lib/db";

export interface HolidayRow {
  id: string;
  date: string;
  name: string;
  isOptional: boolean;
}

export async function listHolidaysForYear(year: number): Promise<HolidayRow[]> {
  const rows = await db.holiday.findMany({
    where: { date: { gte: new Date(`${year}-01-01T00:00:00Z`), lte: new Date(`${year}-12-31T00:00:00Z`) } },
    orderBy: { date: "asc" },
    select: { id: true, date: true, name: true, isOptional: true },
  });
  return rows.map((r) => ({ id: r.id, date: r.date.toISOString().slice(0, 10), name: r.name, isOptional: r.isOptional }));
}

/** Holidays from `fromIso` (inclusive), soonest first. Used by the header calendar. */
export async function listUpcomingHolidays(fromIso: string, limit = 8): Promise<HolidayRow[]> {
  const rows = await db.holiday.findMany({
    where: { date: { gte: new Date(`${fromIso}T00:00:00Z`) } },
    orderBy: { date: "asc" },
    take: limit,
    select: { id: true, date: true, name: true, isOptional: true },
  });
  return rows.map((r) => ({ id: r.id, date: r.date.toISOString().slice(0, 10), name: r.name, isOptional: r.isOptional }));
}

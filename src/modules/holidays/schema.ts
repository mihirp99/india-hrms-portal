import { z } from "zod";

/**
 * Holiday calendar - INTERIM version built by Mihir so Leave management could count working days
 * (see docs/HANDOFF_HOLIDAYS.md). Owner: Vaibhav. Pure validation, no database.
 */

const collapse = (value: string) => value.replace(/\s+/g, " ").trim();

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export const holidaySchema = z.object({
  date: z.string().refine(isIsoDate, "Choose a valid date."),
  name: z
    .string()
    .transform(collapse)
    .pipe(z.string().min(2, "Enter the holiday name (at least 2 characters).").max(100, "The name is too long (100 characters at most).")),
  isOptional: z.boolean(),
});
export type HolidayInput = z.infer<typeof holidaySchema>;

export const holidayIdSchema = z.uuid("Unknown holiday.");

/** The year shown on the screen; anything unusable falls back to `fallback`. */
export function parseYear(value: string | undefined | null, fallback: number): number {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isInteger(n) && n >= 2000 && n <= 2100 ? n : fallback;
}

const weekdayDate = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "Fri, 25 Dec 2026" for a "YYYY-MM-DD" calendar day. */
export function formatHolidayDate(iso: string): string {
  return weekdayDate.format(new Date(`${iso}T00:00:00Z`));
}

/** The current calendar year in India (IST). */
export function currentYearIST(now: Date = new Date()): number {
  return Number.parseInt(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(now), 10);
}

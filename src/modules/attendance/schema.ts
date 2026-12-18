import { z } from "zod";
import { isIsoDate } from "./rules";

const isoDate = z.string().refine(isIsoDate, "Choose a valid date.");

export const punchKindSchema = z.enum(["CHECK_IN", "CHECK_OUT", "BREAK_START", "BREAK_END"]);
export const scheduleKindSchema = z.enum(["STANDARD", "ROTATIONAL"]);

export const selfPunchSchema = z.object({
  kind: punchKindSchema,
  note: z
    .string()
    .trim()
    .max(200, "Keep the note under 200 characters.")
    .optional()
    .transform((v) => (v ? v : undefined)),
});

export const adminPunchSchema = z.object({
  employeeId: z.uuid("Unknown employee."),
  kind: punchKindSchema,
  /** Optional override clock time as ISO datetime; defaults to server now. */
  punchedAt: z.string().datetime({ offset: true }).optional(),
  note: z.string().trim().min(5, "Enter a short reason (at least 5 characters).").max(300),
});

export const profileUpdateSchema = z.object({
  employeeId: z.uuid("Unknown employee."),
  scheduleKind: scheduleKindSchema,
  expectedMinutesPerDay: z.number().int().min(240).max(720).default(540),
});

export const cycleSettleSchema = z.object({
  employeeId: z.uuid("Unknown employee."),
  cycleKey: z.string().regex(/^\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}$/, "Choose an attendance cycle."),
});

export const dayQuerySchema = z.object({
  date: isoDate.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  employeeId: z.uuid().optional(),
});

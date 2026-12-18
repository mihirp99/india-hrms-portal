import { z } from "zod";
import { PUNCH_KINDS } from "./rules";

const punchKindSchema = z.enum(PUNCH_KINDS, "Choose a punch type.");

export const punchLineSchema = z.object({
  kind: punchKindSchema,
  /** Wall-clock time in India Standard Time, HH:MM. Combined with the request date on the server. */
  time: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, "Enter the time as HH:MM (India Standard Time)."),
});

export const applySchema = z.object({
  /** IST calendar day YYYY-MM-DD. */
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
  reason: z.string().trim().min(5, "Enter a short reason (at least 5 characters).").max(500, "Keep the reason under 500 characters."),
  punches: z.array(punchLineSchema).min(1, "Add at least one punch.").max(8, "At most 8 punches per request."),
  /** Optional: HR/Admin applying for someone else. */
  employeeId: z.uuid("Unknown employee.").optional(),
});

export const cancelSchema = z.object({
  requestId: z.uuid("Unknown request."),
  reason: z.string().trim().max(500).optional().default(""),
});

export type ApplyInput = z.infer<typeof applySchema>;

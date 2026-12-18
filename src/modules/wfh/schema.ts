import { z } from "zod";
import { MAX_REASON_LENGTH, isIsoDate } from "./rules";

/** Input validation for work-from-home requests. Every server action parses with these. */

export const applyWfhSchema = z.object({
  startDate: z.string().refine(isIsoDate, "Choose a valid start date."),
  endDate: z.string().refine(isIsoDate, "Choose a valid end date."),
  reason: z
    .string()
    .transform((v) => v.trim())
    .pipe(z.string().max(MAX_REASON_LENGTH, `The reason can be at most ${MAX_REASON_LENGTH} characters.`)),
  /** HR / Admin only: request for this employee instead of yourself. */
  employeeId: z.uuid("Choose an employee.").nullish(),
});
export type ApplyWfhInput = z.infer<typeof applyWfhSchema>;

export const cancelWfhSchema = z.object({
  requestId: z.uuid("This work-from-home request could not be found."),
  reason: z
    .string()
    .transform((v) => v.trim())
    .pipe(z.string().max(MAX_REASON_LENGTH, `The reason can be at most ${MAX_REASON_LENGTH} characters.`)),
});

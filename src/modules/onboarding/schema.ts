import { z } from "zod";
import { ROLES } from "@/lib/rbac/roles";
import { CANCEL_REASON_MAX, CANCEL_REASON_MIN, MAX_OFFSET_DAYS, MIN_OFFSET_DAYS, NOTE_MAX, OWNER_ROLES } from "./rules";

/** Input validation (zod), always run on the server. */

const blank = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

export const idSchema = z.uuid("Unknown record.");

export const templateSchema = z.object({
  name: z
    .string({ error: "Enter a template name." })
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(2, "Enter a template name (at least 2 characters).").max(80, "The name is too long (80 characters at most).")),
  description: z.preprocess(blank, z.string().trim().max(300, "The description is too long (300 characters at most).").optional()),
});

export const templateItemSchema = z.object({
  title: z
    .string({ error: "Enter a title." })
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(2, "Enter a title (at least 2 characters).").max(160, "The title is too long (160 characters at most).")),
  description: z.preprocess(blank, z.string().trim().max(500, "The description is too long (500 characters at most).").optional()),
  ownerRole: z.enum(OWNER_ROLES, "Choose who owns the task."),
  dueOffsetDays: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : typeof v === "string" ? Number(v) : v),
    z
      .number({ error: "Enter the number of days (0 is the joining day, negative is before)." })
      .int("Enter a whole number of days.")
      .min(MIN_OFFSET_DAYS, `At most ${-MIN_OFFSET_DAYS} days before joining.`)
      .max(MAX_OFFSET_DAYS, `At most ${MAX_OFFSET_DAYS} days after joining.`),
  ),
  isRequired: z.boolean(),
});

export type TemplateItemFormInput = z.infer<typeof templateItemSchema>;

export const noteSchema = z.preprocess(blank, z.string().trim().max(NOTE_MAX, `The note is too long (${NOTE_MAX} characters at most).`).optional());

export const cancelReasonSchema = z
  .string({ error: "Give a reason for cancelling." })
  .trim()
  .min(CANCEL_REASON_MIN, "Give a reason for cancelling.")
  .max(CANCEL_REASON_MAX, `The reason is too long (${CANCEL_REASON_MAX} characters at most).`);

/** The onboarding options of the New joiner wizard (the employee fields are validated by the Employee master). */
export const joinerOptionsSchema = z.object({
  mode: z.enum(["new", "existing"], "Choose whether the joiner is a new or an existing employee."),
  templateId: z.uuid("Choose an onboarding template."),
  employeeId: z.preprocess(blank, z.uuid("Choose an employee.").optional()),
  createLogin: z.boolean(),
  loginRole: z.enum(ROLES, "Choose a role for the login.").default("STAFF"),
  sendWelcome: z.boolean(),
});

export type JoinerOptions = z.infer<typeof joinerOptionsSchema>;

export function checked(value: string | undefined): boolean {
  return value === "on" || value === "true" || value === "1";
}

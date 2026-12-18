import { z } from "zod";
import { normalizeIndianMobile } from "@/modules/employees/schema";

/** Fields an employee may change on My profile. Job details are not in this schema, so they cannot be posted. */

const blankToUndefined = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

const optionalText = (max: number, message: string) => z.preprocess(blankToUndefined, z.string().trim().max(max, message).optional());

const mobile = (message: string) =>
  z.preprocess(
    blankToUndefined,
    z
      .string()
      .trim()
      .transform((v, ctx) => {
        const normalised = normalizeIndianMobile(v);
        if (!normalised) {
          ctx.addIssue({ code: "custom", message });
          return z.NEVER;
        }
        return normalised;
      })
      .optional(),
  );

const optionalEmail = z.preprocess(
  blankToUndefined,
  z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")).refine((v) => v.length <= 200, "The email is too long.").optional(),
);

export const CONTACT_FIELDS = ["personalEmail", "phone", "address", "emergencyContactName", "emergencyContactPhone"] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];

export const contactSchema = z
  .object({
    personalEmail: optionalEmail,
    phone: mobile("Enter a 10-digit Indian mobile number, for example 98765 43210 (+91 is optional)."),
    address: optionalText(500, "The address is too long (500 characters at most)."),
    emergencyContactName: optionalText(100, "The emergency contact name is too long (100 characters at most)."),
    emergencyContactPhone: mobile("Enter a 10-digit Indian mobile number for the emergency contact."),
  })
  .superRefine((v, ctx) => {
    if (v.emergencyContactName && !v.emergencyContactPhone) {
      ctx.addIssue({ code: "custom", path: ["emergencyContactPhone"], message: "Enter the emergency contact's phone number too." });
    }
    if (v.emergencyContactPhone && !v.emergencyContactName) {
      ctx.addIssue({ code: "custom", path: ["emergencyContactName"], message: "Enter the emergency contact's name too." });
    }
  });

export type ContactInput = z.infer<typeof contactSchema>;

export function changedContactFields(before: Record<ContactField, string | null>, after: ContactInput): ContactField[] {
  return CONTACT_FIELDS.filter((field) => (before[field] ?? null) !== (after[field] ?? null));
}

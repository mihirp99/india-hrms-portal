import { z } from "zod";
import { normalizeIndianMobile, PAN_PATTERN } from "@/modules/employees/schema";
import { aadhaarLast4FromInput } from "./rules";

/** Fields an employee may change on My profile. Job details are not in this schema, so they cannot be posted. */

const blankToUndefined = (value: unknown) => (value == null || (typeof value === "string" && value.trim() === "") ? undefined : value);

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

const pin = z.preprocess(
  blankToUndefined,
  z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, "Enter a 6-digit PIN code.")
    .optional(),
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

const addressFields = {
  line1: optionalText(120, "Address line 1 is too long (120 characters at most)."),
  line2: optionalText(120, "Address line 2 is too long (120 characters at most)."),
  country: optionalText(60, "The country is too long (60 characters at most)."),
  state: optionalText(60, "The state is too long (60 characters at most)."),
  city: optionalText(60, "The city is too long (60 characters at most)."),
  pin,
};

export const profileSchema = z
  .object({
    personalEmail: optionalEmail,
    phone: mobile("Enter a 10-digit Indian mobile number, for example 98765 43210 (+91 is optional)."),
    fatherName: optionalText(100, "The father's name is too long (100 characters at most)."),
    motherName: optionalText(100, "The mother's name is too long (100 characters at most)."),
    hasSpouse: z.enum(["YES", "NO"], { message: "Choose whether you have a spouse." }),
    spouseName: optionalText(100, "The spouse name is too long (100 characters at most)."),
    spouseRelation: z.preprocess(blankToUndefined, z.enum(["HUSBAND", "WIFE"], { message: "Choose Husband or Wife." }).optional()),
    emergencyContactName: optionalText(100, "The emergency contact name is too long (100 characters at most)."),
    emergencyContactRelation: optionalText(60, "The relationship is too long (60 characters at most)."),
    emergencyContactPhone: mobile("Enter a 10-digit Indian mobile number for the emergency contact."),
    emergencyContactAddress: optionalText(300, "The emergency contact address is too long (300 characters at most)."),
    permanentLine1: addressFields.line1,
    permanentLine2: addressFields.line2,
    permanentCountry: addressFields.country,
    permanentState: addressFields.state,
    permanentCity: addressFields.city,
    permanentPin: addressFields.pin,
    currentSameAsPermanent: z.preprocess((value) => value === "on" || value === "true" || value === true, z.boolean()),
    currentLine1: addressFields.line1,
    currentLine2: addressFields.line2,
    currentCountry: addressFields.country,
    currentState: addressFields.state,
    currentCity: addressFields.city,
    currentPin: addressFields.pin,
    panNumber: z.preprocess(blankToUndefined, z.string().trim().optional()),
    aadhaarNumber: z.preprocess(blankToUndefined, z.string().trim().optional()),
    uanNumber: z.preprocess(blankToUndefined, z.string().trim().optional()),
  })
  .superRefine((v, ctx) => {
    if (v.emergencyContactName && !v.emergencyContactPhone) {
      ctx.addIssue({ code: "custom", path: ["emergencyContactPhone"], message: "Enter the emergency contact's phone number too." });
    }
    if (v.emergencyContactPhone && !v.emergencyContactName) {
      ctx.addIssue({ code: "custom", path: ["emergencyContactName"], message: "Enter the emergency contact's name too." });
    }
    if (v.hasSpouse === "YES") {
      if (!v.spouseName) ctx.addIssue({ code: "custom", path: ["spouseName"], message: "Enter the spouse name." });
      if (!v.spouseRelation) ctx.addIssue({ code: "custom", path: ["spouseRelation"], message: "Choose Husband or Wife." });
    }
    if (v.panNumber && !PAN_PATTERN.test(v.panNumber.replace(/\s/g, "").toUpperCase())) {
      ctx.addIssue({ code: "custom", path: ["panNumber"], message: "Enter a valid PAN: 5 letters, 4 digits, 1 letter (for example ABCDE1234F)." });
    }
    if (v.aadhaarNumber && !aadhaarLast4FromInput(v.aadhaarNumber)) {
      ctx.addIssue({ code: "custom", path: ["aadhaarNumber"], message: "Enter the 12-digit Aadhaar number. Only the last 4 digits are stored." });
    }
    if (v.uanNumber && !/^\d{12}$/.test(v.uanNumber.replace(/\s/g, ""))) {
      ctx.addIssue({ code: "custom", path: ["uanNumber"], message: "Enter a valid 12-digit UAN." });
    }
  });

export type ProfileInput = z.infer<typeof profileSchema>;

export function normalizedStatutory(input: ProfileInput): { panNumber?: string; aadhaarLast4?: string; uanNumber?: string } {
  return {
    panNumber: input.panNumber ? input.panNumber.replace(/\s/g, "").toUpperCase() : undefined,
    aadhaarLast4: input.aadhaarNumber ? aadhaarLast4FromInput(input.aadhaarNumber) ?? undefined : undefined,
    uanNumber: input.uanNumber ? input.uanNumber.replace(/\s/g, "") : undefined,
  };
}

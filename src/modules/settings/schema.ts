import { z } from "zod";

const collapse = (value: string) => value.replace(/\s+/g, " ").trim();
const optionalText = (max: number, tooLong: string) =>
  z
    .string()
    .transform(collapse)
    .pipe(z.string().max(max, tooLong))
    .transform((value) => (value === "" ? null : value));

export const companyProfileSchema = z.object({
  companyName: z
    .string()
    .transform(collapse)
    .pipe(z.string().min(2, "Enter the company name.").max(120, "The company name is too long (120 characters at most).")),
  legalName: optionalText(160, "The legal name is too long (160 characters at most)."),
  address: z
    .string()
    .transform((value) => value.replace(/\r\n/g, "\n").trim())
    .pipe(z.string().max(400, "The address is too long (400 characters at most)."))
    .transform((value) => (value === "" ? null : value)),
  city: optionalText(80, "The city is too long (80 characters at most)."),
  state: optionalText(80, "The state is too long (80 characters at most)."),
  pinCode: z
    .string()
    .transform(collapse)
    .pipe(z.union([z.literal(""), z.string().regex(/^[1-9][0-9]{5}$/, "Enter a 6-digit PIN code.")]))
    .transform((value) => (value === "" ? null : value)),
  phone: optionalText(30, "The phone number is too long (30 characters at most)."),
  email: z
    .string()
    .transform((value) => value.trim().toLowerCase())
    .pipe(z.union([z.literal(""), z.email("Enter a valid email address.")]))
    .transform((value) => (value === "" ? null : value)),
  website: z
    .string()
    .transform(collapse)
    .pipe(z.union([z.literal(""), z.url("Enter a website that starts with http:// or https://.").max(200, "The website is too long.")]))
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || value.startsWith("http://") || value.startsWith("https://"), "Enter a website that starts with http:// or https://."),
});

export type CompanyProfileInput = z.infer<typeof companyProfileSchema>;

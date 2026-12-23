import { z } from "zod";

const collapse = (value: string) => value.replace(/\s+/g, " ").trim();

export const announcementSchema = z.object({
  title: z
    .string()
    .transform(collapse)
    .pipe(z.string().min(3, "Enter a title of at least 3 characters.").max(120, "The title is too long (120 characters at most).")),
  body: z
    .string()
    .transform((v) => v.replace(/\r\n/g, "\n").trim())
    .pipe(z.string().min(3, "Write the notice (at least 3 characters).").max(4000, "The notice is too long (4000 characters at most).")),
  isPinned: z.boolean(),
  isPublished: z.boolean(),
});
export type AnnouncementInput = z.infer<typeof announcementSchema>;

export const announcementIdSchema = z.uuid("Unknown announcement.");

export function canManageAnnouncements(role: string): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "HR";
}

import { z } from "zod";
import { ROLES } from "@/lib/rbac/roles";

export const createUserSchema = z.object({
  name: z.string().trim().min(2, "Enter the full name.").max(100, "The name is too long."),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")).refine((v) => v.length <= 200, "The email is too long."),
  role: z.enum(ROLES, "Choose a role."),
});

export const userIdSchema = z.uuid("Unknown user.");
export const roleSchema = z.enum(ROLES, "Choose a role.");
export const accessActionSchema = z.enum(["lock", "deactivate", "activate", "delete", "clear-lockout"]);
export type AccessAction = z.infer<typeof accessActionSchema>;

import "server-only";
import { hashPassword } from "@/lib/auth/password";
import { generateTempPassword } from "@/lib/auth/password-policy";
import type { Role } from "@/lib/rbac/roles";

/**
 * The ONE way a new portal login is prepared: a random temporary password (hashed here, shown once to the
 * person who creates the account) and the "must change password at first sign-in" flag. Used by Admin user
 * management and by the Employee master's "Create portal login", so both behave identically.
 */
export async function prepareNewUser(input: { name: string; email: string; role: Role }) {
  const tempPassword = generateTempPassword();
  return {
    tempPassword,
    data: { name: input.name, email: input.email, role: input.role, passwordHash: await hashPassword(tempPassword), mustChangePassword: true },
  };
}

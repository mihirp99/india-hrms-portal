"use server";

import { redirect } from "next/navigation";
import { createSession, destroySession, getCurrentUser } from "@/lib/auth/dal";
import { authenticate, loginSchema } from "@/lib/auth/login";
import { logAudit } from "@/lib/audit";
import { ROLE_HOME } from "@/lib/rbac/roles";

export interface LoginState {
  error?: string;
  email?: string;
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  const typedEmail = String(formData.get("email") ?? "");

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check your details and try again.", email: typedEmail };
  }

  const result = await authenticate(parsed.data.email, parsed.data.password);
  if (!result.ok) return { error: result.error, email: typedEmail };

  await createSession(result.user);
  redirect(ROLE_HOME[result.user.role]);
}

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  if (user) await logAudit({ userId: user.id, action: "auth.logout" });
  await destroySession();
  redirect("/login");
}

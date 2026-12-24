"use server";

import { z } from "zod";
import { requestPasswordReset, RESET_REQUEST_MESSAGE } from "@/lib/auth/password-reset";

export interface ForgotPasswordState {
  error?: string;
  message?: string;
  email?: string;
  devResetPath?: string;
}

const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter your work email."));

export async function forgotPasswordAction(_prev: ForgotPasswordState, formData: FormData): Promise<ForgotPasswordState> {
  const typed = String(formData.get("email") ?? "");
  const parsed = emailSchema.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Enter your work email.", email: typed };

  const result = await requestPasswordReset(parsed.data);
  return { message: RESET_REQUEST_MESSAGE, email: parsed.data, devResetPath: result.devResetPath };
}

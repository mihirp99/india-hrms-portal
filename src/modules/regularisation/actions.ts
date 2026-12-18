"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { applyRegularisation, cancelRegularisation, type Result } from "./service";

export interface ActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
  id?: string;
}

function refresh(requestId?: string) {
  revalidatePath("/modules/regularisation", "layout");
  if (requestId) revalidatePath(`/modules/regularisation/${requestId}`);
  revalidatePath("/modules/attendance", "layout");
  revalidatePath("/modules/approvals");
  revalidatePath("/", "layout");
}

function toResult(result: Result): ActionResult {
  return result.ok ? { ok: true, message: result.message, id: result.id } : { error: result.error };
}

export async function applyRegularisationAction(input: unknown): Promise<ActionResult> {
  const user = await requireModule("regularisation");
  const result = await applyRegularisation(user, input);
  if (result.ok) refresh(result.id);
  return toResult(result);
}

export async function cancelRegularisationAction(requestId: string, reason: string): Promise<ActionResult> {
  const user = await requireModule("regularisation");
  const result = await cancelRegularisation(user, { requestId, reason });
  refresh(requestId);
  return toResult(result);
}

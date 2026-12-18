"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { applyForWfh, cancelWfh, type WfhResult } from "./service";

export interface WfhActionResult {
  ok?: boolean;
  error?: string;
  errors?: string[];
  message?: string;
  id?: string;
}

function refresh(requestId?: string) {
  revalidatePath("/modules/wfh", "layout");
  if (requestId) revalidatePath(`/modules/wfh/${requestId}`);
  revalidatePath("/modules/approvals");
  revalidatePath("/", "layout");
}

function toResult(result: WfhResult): WfhActionResult {
  return result.ok ? { ok: true, message: result.message, id: result.id } : { error: result.error, errors: result.errors };
}

export async function applyWfhAction(input: unknown): Promise<WfhActionResult> {
  const user = await requireModule("wfh");
  const result = await applyForWfh(user, input);
  if (result.ok) refresh(result.id);
  return toResult(result);
}

export async function cancelWfhAction(requestId: string, reason: string): Promise<WfhActionResult> {
  const user = await requireModule("wfh");
  const result = await cancelWfh(user, { requestId, reason });
  refresh(requestId);
  return toResult(result);
}

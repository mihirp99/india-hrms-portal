"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireModule, requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { resolveApprovers } from "./resolver";
import { cancel, createApproval, decide, ApprovalError } from "./service";
import "./register";

/**
 * Screen actions for the approvals module. The rules live in rules.ts and are enforced again inside the engine
 * (service.ts), which re-reads the actor from the database - so what the browser sends is never trusted.
 */

export interface ApprovalActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
  requestId?: string;
}

const PAGE = "/modules/approvals";

function refresh(requestId?: string) {
  revalidatePath(PAGE);
  if (requestId) revalidatePath(`${PAGE}/${requestId}`);
  revalidatePath("/", "layout");
}

const decisionSchema = z.object({ requestId: z.uuid(), decision: z.enum(["APPROVE", "REJECT"]), comment: z.string().max(5000).optional() });

export async function decideApprovalAction(requestId: string, decision: string, comment: string): Promise<ApprovalActionResult> {
  const user = await requireUser();
  const parsed = decisionSchema.safeParse({ requestId, decision, comment });
  if (!parsed.success) return { error: "This request could not be found." };
  const result = await decide({ requestId: parsed.data.requestId, actorId: user.id, decision: parsed.data.decision, comment: parsed.data.comment });
  refresh(parsed.data.requestId);
  return result.ok ? { ok: true, message: result.message, requestId: parsed.data.requestId } : { error: result.error };
}

export async function cancelApprovalAction(requestId: string): Promise<ApprovalActionResult> {
  const user = await requireUser();
  const id = z.uuid().safeParse(requestId);
  if (!id.success) return { error: "This request could not be found." };
  const result = await cancel({ requestId: id.data, actorId: user.id });
  refresh(id.data);
  return result.ok ? { ok: true, message: result.message, requestId: id.data } : { error: result.error };
}

/** Admin only. Creates a demo request of the built-in "sample" type so the whole flow can be tried before leave or WFH exist. */
export async function createSampleApprovalAction(variant: string): Promise<ApprovalActionResult> {
  const admin = await requireModule("approvals");
  if (admin.role !== "ADMIN" && admin.role !== "SUPER_ADMIN") return { error: "Only an Admin can create sample requests." };
  // "manager" asks the resolver, exactly like leave or WFH will: reporting manager first (when the Admin has an employee record
  // with a manager who has a portal login), then HR; without a usable manager it is HR only.
  const steps =
    variant === "manager"
      ? await resolveApprovers("sample", admin.id)
      : variant === "two"
        ? [{ approverRole: "HR" as const }, { approverRole: "FINANCE" as const }]
        : [{ approverRole: "HR" as const }];
  const count = await db.approvalRequest.count({ where: { typeKey: "sample" } });
  try {
    const { id } = await createApproval({
      typeKey: "sample",
      subjectType: "sample",
      subjectId: randomUUID(),
      requesterId: admin.id,
      title: `Sample approval request #${count + 1}`,
      summary:
        variant === "manager"
          ? "A demo request routed by the approver resolver: your reporting manager first, then HR. It has no business effect."
          : variant === "two"
            ? "A demo request with two steps (HR, then Finance). It has no business effect."
            : "A demo request with one step (HR). It has no business effect.",
      steps,
    });
    refresh(id);
    return { ok: true, message: "Sample request created. The approvers have been notified.", requestId: id };
  } catch (error) {
    if (error instanceof ApprovalError) return { error: error.message };
    throw error;
  }
}

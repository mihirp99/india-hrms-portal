import { NextResponse } from "next/server";
import { destroySession, getCurrentUser } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";

export async function POST() {
  const user = await getCurrentUser();
  if (user) await logAudit({ userId: user.id, action: "auth.logout" });
  await destroySession();
  return NextResponse.json({ ok: true });
}

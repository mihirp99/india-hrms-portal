import { NextResponse } from "next/server";
import { withModule } from "@/lib/auth/api";
import { modulesForRole } from "@/modules/registry";

/** Example of a guarded API: any signed-in role may call it, and it answers "who am I, what can I open?". */
export const GET = withModule("auth", async (user) => {
  const modules = modulesForRole(user.role, { hasScreen: true }).map((m) => m.key);
  return NextResponse.json({ user, modules });
});

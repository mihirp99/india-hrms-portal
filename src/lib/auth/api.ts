import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { canOpenModule } from "@/modules/registry";
import type { Role } from "@/lib/rbac/roles";

/**
 * Guards for API route handlers (src/app/api/**\/route.ts).
 * Every API must check access ON THE SERVER - hiding a button in the UI is not security.
 *
 * Usage:
 *   export const GET = withRole(["ADMIN"], async (user) => NextResponse.json({ ... }));
 *   export const GET = withModule("leave", async (user, request) => NextResponse.json({ ... }));
 */

type Handler<C> = (user: CurrentUser, request: Request, context: C) => Promise<Response> | Response;

export function withRole<C = unknown>(allowed: readonly Role[], handler: Handler<C>) {
  return async (request: Request, context: C): Promise<Response> => {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
    if (user.mustChangePassword) return NextResponse.json({ error: "Change your temporary password first.", code: "PASSWORD_CHANGE_REQUIRED" }, { status: 403 });
    if (!allowed.includes(user.role)) {
      await logAudit({ userId: user.id, action: "access.denied", entity: "api", detail: { path: new URL(request.url).pathname, role: user.role } });
      return NextResponse.json({ error: "You do not have access to this." }, { status: 403 });
    }
    return handler(user, request, context);
  };
}

export function withModule<C = unknown>(moduleKey: string, handler: Handler<C>) {
  return async (request: Request, context: C): Promise<Response> => {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
    if (user.mustChangePassword) return NextResponse.json({ error: "Change your temporary password first.", code: "PASSWORD_CHANGE_REQUIRED" }, { status: 403 });
    if (!canOpenModule(user.role, moduleKey, user.assignedModules)) {
      await logAudit({ userId: user.id, action: "access.denied", entity: "module", entityId: moduleKey, detail: { role: user.role } });
      return NextResponse.json({ error: "You do not have access to this." }, { status: 403 });
    }
    return handler(user, request, context);
  };
}

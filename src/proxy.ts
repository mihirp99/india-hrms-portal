import { NextResponse, type NextRequest } from "next/server";
import { decryptSession, SESSION_COOKIE } from "@/lib/auth/session";
import { ROLE_HOME, type Role } from "@/lib/rbac/roles";

/**
 * First, cheap gate on every page request (Next.js 16 calls this file `proxy.ts`).
 * It only checks the signed cookie - NOT the database - so it is a fast front door, not the real lock.
 * The real checks live in src/lib/auth/dal.ts (pages) and src/lib/auth/api.ts (APIs).
 */

const ROLE_PREFIX: Record<string, Role> = {
  "/admin": "ADMIN",
  "/hr": "HR",
  "/finance": "FINANCE",
  "/staff": "STAFF",
  "/it-admin": "IT_ADMIN",
};

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = await decryptSession(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login" || pathname === "/forgot-password" || pathname === "/reset-password") {
    if (pathname === "/login" && session) return NextResponse.redirect(new URL(ROLE_HOME[session.role], request.url));
    return NextResponse.next();
  }

  if (!session) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (pathname === "/") {
    return NextResponse.redirect(new URL(ROLE_HOME[session.role], request.url));
  }

  for (const [prefix, role] of Object.entries(ROLE_PREFIX)) {
    const allowed = prefix === "/admin" ? session.role === "ADMIN" || session.role === "SUPER_ADMIN" : session.role === role;
    if ((pathname === prefix || pathname.startsWith(`${prefix}/`)) && !allowed) {
      return NextResponse.redirect(new URL("/forbidden", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  // Skip API routes (they return JSON 401/403 themselves), Next internals and files like .svg/.png/.ico
  matcher: ["/((?!api|_next/static|_next/image|.*\\..*).*)"],
};

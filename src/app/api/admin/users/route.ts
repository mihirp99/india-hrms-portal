import { NextResponse } from "next/server";
import { withRole } from "@/lib/auth/api";
import { db } from "@/lib/db";

/** Example of an Admin-only API. Note: password hashes are never selected. */
export const GET = withRole(["ADMIN", "SUPER_ADMIN"], async () => {
  const users = await db.user.findMany({
    select: { id: true, name: true, email: true, role: true, status: true, lastLoginAt: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ users });
});

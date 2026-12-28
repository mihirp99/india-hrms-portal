import { NextResponse } from "next/server";
import { withRole } from "@/lib/auth/api";
import { db } from "@/lib/db";

/** Example of an API for Admin, Super Admin and IT Admin. Note: password hashes are never selected. */
export const GET = withRole(["ADMIN", "SUPER_ADMIN", "IT_ADMIN"], async () => {
  const users = await db.user.findMany({
    select: { id: true, name: true, email: true, role: true, status: true, lastLoginAt: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ users });
});

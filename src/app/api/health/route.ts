import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** Public health check for uptime monitors. Reveals only "ok / not ok", never details. */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok" });
  } catch {
    return NextResponse.json({ status: "error" }, { status: 503 });
  }
}

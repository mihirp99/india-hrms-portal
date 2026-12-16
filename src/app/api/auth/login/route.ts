import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth/dal";
import { authenticate, loginSchema } from "@/lib/auth/login";

/** JSON login for scripts and tests (the web form uses a server action instead). */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }

  const result = await authenticate(parsed.data.email, parsed.data.password);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 401 });

  await createSession(result.user);
  return NextResponse.json({ user: result.user });
}

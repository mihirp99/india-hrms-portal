import { jwtVerify, SignJWT } from "jose";
import { isRole, type Role } from "@/lib/rbac/roles";

export const SESSION_COOKIE = "hrms_session";

export interface SessionPayload {
  userId: string;
  role: Role;
  sessionVersion: number;
}

function secretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32 || secret.startsWith("change-me")) {
    throw new Error(
      "AUTH_SECRET is missing, too short, or still the placeholder. Generate one with `npm run secret` and put it in .env (see README step 5).",
    );
  }
  return new TextEncoder().encode(secret);
}

export function sessionMaxAgeSeconds(): number {
  const hours = Number(process.env.SESSION_HOURS ?? "8");
  return Math.round((Number.isFinite(hours) && hours > 0 ? hours : 8) * 3600);
}

export async function encryptSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ role: payload.role, sv: payload.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${sessionMaxAgeSeconds()}s`)
    .sign(secretKey());
}

/** Returns the session, or null if the token is missing, tampered with or expired. */
export async function decryptSession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || !isRole(payload.role)) return null;
    const sessionVersion = typeof payload.sv === "number" ? payload.sv : 0;
    return { userId: payload.sub, role: payload.role, sessionVersion };
  } catch {
    return null;
  }
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: sessionMaxAgeSeconds(),
  };
}

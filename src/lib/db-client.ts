import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Builds a Prisma client from DATABASE_URL. Used by the app (via src/lib/db.ts) and by
 * command-line scripts (seed, db:check). Do not import this from React components.
 *
 * DATABASE_URL looks like: postgresql://USER:PASSWORD@HOST:5432/DB?sslmode=require
 * `sslmode` is translated here because the Node `pg` driver and the Prisma CLI read it differently:
 *   - disable / unset              -> no TLS (fine for a local database)
 *   - require / prefer / no-verify -> encrypted, certificate not verified
 *   - verify-ca / verify-full      -> encrypted and certificate verified
 */
export function createPrismaClient(): PrismaClient {
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in (see README).");
  }

  const url = new URL(raw);
  const sslMode = url.searchParams.get("sslmode");
  const schema = url.searchParams.get("schema") ?? undefined;
  url.searchParams.delete("sslmode");
  url.searchParams.delete("schema");

  let ssl: false | { rejectUnauthorized: boolean } = false;
  if (sslMode === "verify-ca" || sslMode === "verify-full") ssl = { rejectUnauthorized: true };
  else if (sslMode && sslMode !== "disable") ssl = { rejectUnauthorized: false };

  const adapter = new PrismaPg({ connectionString: url.toString(), ssl, max: 10 }, schema ? { schema } : undefined);
  return new PrismaClient({ adapter });
}

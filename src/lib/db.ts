import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { createPrismaClient } from "@/lib/db-client";

/** One shared Prisma client for the whole app (server only). In dev it survives hot reloads. */
const globalForDb = globalThis as unknown as { __hrmsDb?: PrismaClient };

export const db: PrismaClient = globalForDb.__hrmsDb ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForDb.__hrmsDb = db;

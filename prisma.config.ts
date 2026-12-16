import "dotenv/config";
import { defineConfig } from "prisma/config";

// `prisma generate` must work even before a .env file exists (e.g. right after `npm install`),
// so DATABASE_URL falls back to an empty string here. Commands that talk to the database
// (migrate, seed, studio) will fail with a clear error if it is still empty.
export default defineConfig({
  schema: "prisma/schema",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL ?? "",
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL || undefined,
  },
});

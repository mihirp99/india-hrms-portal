import "dotenv/config";
import { createPrismaClient } from "../src/lib/db-client";

/** `npm run db:check` - confirms the app can reach the database and the tables exist. */
async function main() {
  const db = createPrismaClient();
  try {
    const [row] = await db.$queryRaw<{ version: string }[]>`SELECT version() AS version`;
    console.log("Connected:", row.version.split(" on ")[0]);
    const users = await db.user.count();
    console.log(`Tables OK. Users in database: ${users}`);
    if (users === 0) console.log("Tip: run `npm run db:seed` to create the role test users.");
  } catch (error) {
    console.error("Could not use the database.");
    console.error(error instanceof Error ? error.message : error);
    console.error("\nCheck DATABASE_URL in .env, that the database is reachable, and that you ran `npm run db:migrate:deploy`.");
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}

main();

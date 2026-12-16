import "dotenv/config";
import { hashPassword } from "../src/lib/auth/password";
import { createPrismaClient } from "../src/lib/db-client";
import { TEST_PASSWORD, TEST_USERS } from "../src/lib/test-users";

/**
 * Creates (or resets) the four role test users. Safe to run many times.
 *   npm run db:seed
 * Refuses to run in production unless you deliberately pass --force.
 */
async function main() {
  if (process.env.NODE_ENV === "production" && !process.argv.includes("--force")) {
    throw new Error("Refusing to seed test users when NODE_ENV=production (use --force only if you really mean it).");
  }

  const db = createPrismaClient();
  try {
    const passwordHash = await hashPassword(TEST_PASSWORD);
    for (const u of TEST_USERS) {
      await db.user.upsert({
        where: { email: u.email },
        create: { email: u.email, name: u.name, role: u.role, passwordHash },
        update: { name: u.name, role: u.role, passwordHash, status: "ACTIVE", failedLoginCount: 0, lockedUntil: null },
      });
      console.log(`  ready: ${u.email} (${u.role})`);
    }
    console.log(`\nSeeded ${TEST_USERS.length} test users. Password for all: ${TEST_PASSWORD}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

import "dotenv/config";
import { createPrismaClient } from "../src/lib/db-client";

/**
 * Removes the @hrms.test demo accounts before real use.
 *
 *   npm run users:remove-test              (only lists what would be removed)
 *   npm run users:remove-test -- --yes     (deletes them)
 *
 * Safety: it refuses to run unless at least one ACTIVE Admin that is NOT a test account exists, so you
 * cannot lock yourself out (create one first with `npm run admin:create`). Audit entries that pointed to
 * the removed accounts are kept (their user reference becomes empty).
 */
async function main() {
  const confirm = process.argv.includes("--yes");
  const db = createPrismaClient();
  try {
    const testUsers = await db.user.findMany({
      where: { email: { endsWith: "@hrms.test" } },
      select: { id: true, email: true, role: true, status: true },
      orderBy: { email: "asc" },
    });
    if (testUsers.length === 0) {
      console.log("No @hrms.test accounts found. Nothing to do.");
      return;
    }
    console.log("Test accounts found:");
    for (const user of testUsers) console.log(`  - ${user.email} (${user.role}, ${user.status})`);

    const realAdmins = await db.user.count({
      where: { role: "ADMIN", status: "ACTIVE", NOT: { email: { endsWith: "@hrms.test" } } },
    });
    if (realAdmins === 0) {
      throw new Error("There is no active real Admin yet. Create one first: npm run admin:create -- --email you@solidcam.in --name \"Your Name\"");
    }
    if (!confirm) {
      console.log("\nDry run. Add --yes to delete these accounts.");
      return;
    }

    const result = await db.user.deleteMany({ where: { email: { endsWith: "@hrms.test" } } });
    await db.auditLog.create({
      data: { action: "user.test_accounts_removed", entity: "user", detail: { count: result.count, via: "command line" } },
    });
    console.log(`\nDeleted ${result.count} test account(s).`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

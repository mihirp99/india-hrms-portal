import "dotenv/config";
import { hashPassword } from "../src/lib/auth/password";
import { generateTempPassword } from "../src/lib/auth/password-policy";
import { createPrismaClient } from "../src/lib/db-client";
import { defaultModuleKeys } from "../src/modules/users/modules";

/**
 * Creates the first real Admin on a new server (the four test users are never created in production).
 *
 *   npm run admin:create -- --email jane@solidcam.in --name "Jane Doe"
 *
 * It prints a one-time temporary password; the person must choose their own at first sign-in.
 *
 * Break-glass recovery: if every Admin is locked out, run the same command with --reset.
 * That sets a new temporary password for an existing account and makes it an active Admin again.
 */
function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  const name = arg("name")?.trim();
  const reset = process.argv.includes("--reset");

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Give a valid work email: npm run admin:create -- --email jane@solidcam.in --name "Jane Doe"');
  }
  if (!name) throw new Error('Give the person\'s full name: --name "Jane Doe"');

  const db = createPrismaClient();
  try {
    const existing = await db.user.findUnique({ where: { email } });
    if (existing && !reset) {
      throw new Error(`${email} already exists. To set a new temporary password and restore Admin access, add --reset.`);
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await hashPassword(tempPassword);
    const user = existing
      ? await db.user.update({
          where: { email },
          data: { passwordHash, mustChangePassword: true, role: "ADMIN", status: "ACTIVE", failedLoginCount: 0, lockedUntil: null },
        })
      : await db.user.create({
          data: {
            email,
            name,
            role: "ADMIN",
            passwordHash,
            mustChangePassword: true,
            moduleAccessRestricted: true,
            moduleAccess: { create: defaultModuleKeys("ADMIN").map((moduleKey) => ({ moduleKey })) },
          },
        });
    if (existing) {
      const modules = defaultModuleKeys("ADMIN");
      await db.user.update({ where: { id: user.id }, data: { moduleAccessRestricted: true } });
      await db.userModuleAccess.deleteMany({ where: { userId: user.id } });
      await db.userModuleAccess.createMany({ data: modules.map((moduleKey) => ({ userId: user.id, moduleKey })) });
    }

    await db.auditLog.create({
      data: {
        userId: user.id,
        action: existing ? "user.admin_recovered" : "user.admin_bootstrapped",
        entity: "user",
        entityId: user.id,
        detail: { via: "command line on the server" },
      },
    });

    console.log(`\n${existing ? "Admin access restored" : "Admin created"}: ${user.name} <${user.email}>`);
    console.log(`Temporary password (shown once, share it privately): ${tempPassword}`);
    console.log("They must choose their own password at first sign-in.\n");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

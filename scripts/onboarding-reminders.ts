import "dotenv/config";

/**
 * Sends the "onboarding task is due" notifications now (each task is announced once). The portal also does this by itself
 * when people open pages, so this script is optional: put it on a daily cron job (for example 08:00 IST) if you want the
 * reminders to go out even on days when nobody has signed in yet.
 *   npm run onboarding:reminders
 */
async function main() {
  const { sendDueReminders } = await import("../src/modules/onboarding/service");
  const { db } = await import("../src/lib/db");
  try {
    const result = await sendDueReminders();
    console.log(`Onboarding reminders: ${result.tasks} task(s) announced, ${result.notified} notification(s) created.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error("Could not send the onboarding reminders.", error instanceof Error ? error.message : error);
  process.exit(1);
});

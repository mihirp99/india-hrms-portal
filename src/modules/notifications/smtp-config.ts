/**
 * Reads the SMTP settings from the environment. Returns null when email is not configured, which is a normal
 * state (development, or a server where nobody has set up a mail account yet): emails are then recorded as SKIPPED.
 * The password is only ever read here and handed to the mail library - never logged, stored or shown.
 */

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string | null;
  password: string | null;
  from: string;
}

type Env = Record<string, string | undefined>;

function truthy(value: string | undefined): boolean | null {
  if (value === undefined || value.trim() === "") return null;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

export function readSmtpConfig(env: Env): SmtpConfig | null {
  const host = env.SMTP_HOST?.trim();
  const from = env.SMTP_FROM?.trim();
  if (!host || !from) return null;

  const port = Number.parseInt(env.SMTP_PORT?.trim() || "", 10);
  const validPort = Number.isInteger(port) && port > 0 && port < 65536 ? port : null;
  const secureSetting = truthy(env.SMTP_SECURE);
  // Port 465 is implicit TLS; everything else (587/25) upgrades with STARTTLS, which nodemailer does when secure is false.
  const secure = secureSetting ?? validPort === 465;
  const user = env.SMTP_USER?.trim() || null;
  const password = env.SMTP_PASSWORD || null;

  return { host, port: validPort ?? (secure ? 465 : 587), secure, user, password, from };
}

/** A failure message that is safe to store and show: single line, no credentials, limited length. */
export function safeErrorMessage(error: unknown, secrets: ReadonlyArray<string | null | undefined> = []): string {
  let text = error instanceof Error ? error.message : typeof error === "string" ? error : "Unknown error";
  for (const secret of secrets) {
    if (secret && secret.length >= 3) text = text.split(secret).join("***");
  }
  text = text.replace(/\s+/g, " ").trim();
  return (text || "Unknown error").slice(0, 300);
}

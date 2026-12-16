"use strict";
/**
 * Start file for the shared-webhosting bundle (Hetzner konsoleH "Node.js" menu: Script path = start.js).
 *
 * 1. Loads the settings file ".env" (first one found: next to this file, then one folder above it).
 *    Real environment variables (for example ones set in konsoleH) always win over the file.
 * 2. Checks that the two required settings exist, so a mistake shows up clearly in the log file.
 * 3. Binds to PORT (environment variable) or --port / -p, default 3000, on all IPv4 interfaces
 *    (override with HRMS_HOSTNAME or --hostname / -H). The machine's own HOSTNAME variable is ignored on
 *    purpose: shared servers set it to the server name, which Next.js would then try to bind to.
 * 4. Starts the self-contained Next.js server (server.js, created by `next build` with output "standalone").
 */
const fs = require("node:fs");
const path = require("node:path");

const log = (message) => console.log(`[hrms ${new Date().toISOString()}] ${message}`);

const candidates = [path.join(__dirname, ".env"), path.join(__dirname, "..", ".env")];
const envFile = candidates.find((file) => fs.existsSync(file));
if (envFile) {
  process.loadEnvFile(envFile);
  log(`settings loaded from ${envFile}`);
} else {
  log("no .env file found (looked next to start.js and one folder above); using environment variables only");
}

function argValue(names) {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    for (const name of names) {
      if (args[i] === name && args[i + 1]) return args[i + 1];
      if (args[i].startsWith(`${name}=`)) return args[i].slice(name.length + 1);
    }
  }
  return undefined;
}

const missing = ["DATABASE_URL", "AUTH_SECRET"].filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`[hrms] Missing required setting(s): ${missing.join(", ")}. Put them in the .env file (see docs/DEPLOYMENT_HETZNER_WEBHOSTING.md).`);
  process.exit(1);
}

process.env.NODE_ENV = "production";
const port = argValue(["--port", "-p"]) ?? process.env.PORT;
if (port) process.env.PORT = String(port);
process.env.HOSTNAME = argValue(["--hostname", "-H"]) ?? process.env.HRMS_HOSTNAME ?? "0.0.0.0";

process.on("unhandledRejection", (reason) => {
  console.error("[hrms] unhandled rejection:", reason);
});

log(`starting on ${process.env.HOSTNAME}:${process.env.PORT ?? "3000 (default)"} with Node ${process.version}`);
require("./server.js");

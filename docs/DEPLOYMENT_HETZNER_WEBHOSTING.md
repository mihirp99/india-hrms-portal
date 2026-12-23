# Running the portal on your existing Hetzner Webhosting (https://team.solidcam.in)

This is the **primary** way to publish the portal: it uses the Hetzner Webhosting account you already pay for, so no
extra server (VPS) is needed. The VPS guide in [DEPLOYMENT.md](DEPLOYMENT.md) remains the alternative if this ever
stops working for you.

It is written for someone who has never run a web application. The developer steps are already done (see
"What is already in place"); the parts only **you** can do are the konsoleH clicks and the DNS record in
"Your checklist".

```
Browser --HTTPS--> Hetzner web server --> HRMS app (Node.js, started and kept running by konsoleH)
                                              |
                                              +--> PostgreSQL database solidin_db0 on the same Hetzner server
```

---

## 1. What is verified and what is not

| Item | Status |
|---|---|
| The app builds as a self-contained bundle (`npm run build:webhosting`), 26 MB, no `.env` inside | **Verified** by running it |
| The bundle starts with plain `node start.js` on a clean database: `/api/health`, login page, login cookie (HttpOnly, Secure, SameSite), forced password change for a temporary password, `/modules/users`, `/modules/audit`, no failed requests in a real browser | **Verified** locally (scratch PostgreSQL) |
| Upload to the server with `deploy/webhosting/deploy.sh` (rsync and the tar fallback), switching to the new version, rollback, `--dry-run` | **Verified** against your real account |
| On the Hetzner server itself, with the real `.env`: `node start.js` starts, connects to `solidin_db0` over TLS (`sslmode=require`) and `/api/health` answers `{"status":"ok"}` | **Verified** (short smoke test on a high port, stopped again, nothing left running) |
| The database already has all migrations applied (`prisma migrate status`: up to date) | **Verified** |
| The konsoleH **Node.js menu** itself (activating it, which port Hetzner forwards to, the restart button, memory limit, log file) | **NOT verified**: it can only be done from your konsoleH login. This guide follows Hetzner's published documentation (https://docs.hetzner.com/managed/administration-on-konsoleh/nodejs/) and its Next.js tutorial. |
| DNS record, Let's Encrypt certificate for `team.solidcam.in` | **NOT verified**: they need your konsoleH login |

Hetzner's own examples start Node.js apps without naming a port (`server.listen()` in their Hello World, plain
`next start` in their Next.js tutorial), so konsoleH evidently takes care of the port. The app therefore needs no
port setting: `start.js` listens on the `PORT` environment variable if one is set, otherwise on 3000. If the site
does not show up after Step 3 below, see the troubleshooting table.

---

## 2. What is already in place on the server

Everything lives in one new folder in the home folder of the account (`/usr/home/solidin/hrms-portal`). The
existing `solidcam.in` website files were not touched.

| Path (relative to the account's home folder) | What it is |
|---|---|
| `hrms-portal/app/` | The live version of the portal (this is the konsoleH **working directory**) |
| `hrms-portal/app.previous/` | The version before it, kept for rollback (appears after the second deployment) |
| `hrms-portal/.env` | The portal's secret settings (database address, login-signing secret). Permissions 600 (only your account can read it). Never touched by a deployment. |
| `hrms-portal/logs/` | Folder for the log file |
| `hrms-portal/incoming/` | Temporary staging folder used during an upload |
| `public_html/hrms/` | The (empty) folder you created when you made the subdomain. It is **not used**: the code deliberately lives outside the publicly served folders so nobody can ever download source files or `.env` by accident. |

What the `.env` contains (values are not shown here on purpose):

```
DATABASE_URL   postgresql://solidin_0:<password, URL-encoded>@dedi5557.your-server.de:5432/solidin_db0?sslmode=require
AUTH_SECRET    a freshly generated random secret (48 random bytes)
SESSION_HOURS  8
APP_URL        https://team.solidcam.in
SHOW_TEST_LOGINS false
FIELD_ENCRYPTION_KEY  a random 32-byte key, base64 (npm run secret:field). Needed for the Employee master's PAN, Aadhaar and UAN fields
```

> **`FIELD_ENCRYPTION_KEY` must be backed up** in a password manager, separately from the server. It encrypts PAN, Aadhaar (last 4) and UAN
> details in the database. If it is lost those values cannot be recovered, and if it is changed without keeping the old one in
> `FIELD_ENCRYPTION_KEY_PREVIOUS` they become unreadable. The portal starts without it; only saving or revealing sensitive employee fields is switched off.

> **Important: this one database is now your production database.** The database `solidin_db0` already contains
> the four test users (`admin@hrms.test`, `hr@hrms.test`, `finance@hrms.test`, `staff@hrms.test`, password
> `Test@12345`, which is public in the source code). **Anybody who knows the address can sign in as them until you
> remove them.** Do this before anyone else is told about the site: Section 4, "Remove the four test users".
> Developers should keep working on their own local database (README, "Option B") and must not point their
> `.env` at `solidin_db0` any more.

---

## 3. Your checklist (the parts only you can do)

Do these in order. Menu names in konsoleH can differ slightly from what is written here; the Hetzner documentation
page above is the reference.

### Step A - Make sure the subdomain exists and has a DNS record

1. Log in to **konsoleH** (https://konsoleh.hetzner.com) and open the domain **solidcam.in**.
2. The subdomain `team` already exists (you created it with the folder `/hrms`; the server has a log folder
   `www_logs/team.solidcam.in` for it). If you cannot find it in the list of subdomains, create it: **Domain
   administration > Subdomains > add `team`**. The folder it asks for does not matter (Node.js ignores it).
3. Open the **DNS** menu of solidcam.in (in konsoleH: *DNS-Verwaltung / DNS administration*) and check for a record
   named `team`. Today there is none (checked from here: `team.solidcam.in` does not resolve yet). Add:

   | Type | Name | Value |
   |---|---|---|
   | A | `team` | `78.46.167.82` |

   `78.46.167.82` is the address of your hosting server (the same address `solidcam.in` uses). If konsoleH offers
   an IPv6 address for the server, you may add an AAAA record too, otherwise skip it.
4. Wait 5 to 30 minutes. You can test from any computer: `ping team.solidcam.in` should show `78.46.167.82`.

### Step B - Switch on Node.js for the subdomain `team.solidcam.in`

> Warning from Hetzner: switching Node.js on for a (sub)domain **turns off PHP/HTML for that subdomain**. That is
> what we want for `team.solidcam.in`. Do it for the **subdomain only**, never for `solidcam.in` itself, otherwise
> your main website stops working. (Node.js is available on Webhosting L/XL.)

1. In konsoleH select the **subdomain `team.solidcam.in`** (not the main domain) and click **Node.js** in the left
   menu.
2. Fill in the form:

   | Field | Value |
   |---|---|
   | Working directory (relative to the home folder) | `hrms-portal/app` |
   | Script path (relative to the working directory) | `start.js` |
   | Version | `24` (22 also works; 24 is what the account uses and what was tested) |
   | Memory limit | `768 MB` if the plan allows it, otherwise `512 MB` (at least 512). See below. |
   | Log file (relative to the home folder) | `hrms-portal/logs/app.log` |
   | Arguments | leave empty |
   | Environment variables | leave empty (the settings come from `hrms-portal/.env`) |

   **Memory:** the portal needs roughly 150 to 300 MB while running (measured on the test machine at about 280 MB
   after a few page loads), so 512 MB is the minimum and 768 MB or 1024 MB is comfortable. The maximum your plan
   allows is normally shown next to the field or in the product description of your Webhosting plan in konsoleH
   (*Product overview*). If saving fails with a message about the limit, lower it step by step; if even 512 MB is
   not accepted, ask Hetzner support.
3. Click **Save settings**, then **Enable / Aktivieren**.
4. Wait about half a minute and open `https://team.solidcam.in/api/health`. You should see `{"status":"ok"}` and
   then `https://team.solidcam.in/login` shows the sign-in page.

   Until Step C (HTTPS) is finished, use `http://team.solidcam.in/...` for this test. The login itself only works
   over HTTPS (the login cookie is marked "Secure").

### Step C - Switch on HTTPS (Let's Encrypt) for `team.solidcam.in`

1. In konsoleH, with the subdomain `team.solidcam.in` selected, open **SSL / SSL encryption** and order the free
   **Let's Encrypt** certificate for `team.solidcam.in`. This only works once the DNS record from Step A is live.
2. Switch on the redirect from HTTP to HTTPS if konsoleH offers it.
3. Check `https://team.solidcam.in/login` shows the padlock.

### Step D - Tell the developer the first Admin

Send the **full name and work email** of the first Admin (for example the HR head). The developer (or you, see
Section 4) creates the account and gets a one-time temporary password, which the person must change at their first
sign-in. After that, remove the four test users (Section 4, "Remove the four test users").

---

## 4. Day-to-day operations

### Deploy an update

On a computer with Node.js 20.19+ (or 22/24) and the code (`git pull` first):

```bash
cd india-hrms-portal
npm ci                       # first time, or after dependencies changed
export SSH_PASSWORD='...'    # or use an SSH key: export HRMS_SSH_KEY=~/.ssh/id_ed25519 (key must be installed on the account)
bash deploy/webhosting/deploy.sh --dry-run   # optional: shows what would happen, changes nothing
bash deploy/webhosting/deploy.sh
```

Do not write the password into any file or into the command itself; with `export` it stays in your current terminal
only. If you do not set `SSH_PASSWORD`, the script asks for it. The script:

1. builds the bundle on your computer (`deploy/webhosting/build-bundle.sh`; nothing is built on the server, which has
   little memory),
2. uploads it over SSH port **222** (port 22 on Hetzner webhosting is SFTP only) into
   `hrms-portal/incoming/<release>/` using `rsync` (or `tar` over ssh if rsync is missing),
3. checks the upload is complete, moves the old `app/` to `app.previous/` and the new version to `app/`.

It only ever touches the folder `hrms-portal` on the server (it refuses any other target). It does **not** change
`.env` and does **not** touch the database. After switching `app/`, the script **restarts the Node.js process over SSH**
by stopping the running `node` process; Hetzner's systemd socket activation starts a new one from `hrms-portal/app` on
the next request. **You do not need konsoleH for normal deploys.** (Set `HRMS_SKIP_RESTART=1` to leave the old process
running. If a restart ever fails, konsoleH > `team.solidcam.in` > **Node.js** > Restart/Save still works as a fallback.)
Check `https://team.solidcam.in/api/health`.

If an update contains database changes (a new folder in `prisma/migrations`), apply them **before** restarting, from
a developer computer (see "Run commands against the live database" below): `npx prisma migrate deploy`.

### Roll back

If a new version misbehaves:

```bash
bash deploy/webhosting/deploy.sh --rollback    # swaps app/ and app.previous/ on the server
```

then restart in the Node.js menu. Only one earlier version is kept. Database changes are **not** rolled back by
this; ask the developer before rolling back across a release that changed the database.

### Read the logs

- The application log is the file `hrms-portal/logs/app.log` (the log field in konsoleH). Download it with WebFTP
  or an FTP client, or over SSH: `ssh -p 222 solidin@dedi5557.your-server.de 'tail -n 100 ~/hrms-portal/logs/app.log'`.
  (konsoleH does not rotate this file; delete or empty it occasionally if it grows large.)
- Web server access/error logs for the subdomain: `www_logs/team.solidcam.in/` (for a Node.js app the important
  messages are in `app.log`).
- A healthy start looks like: `settings loaded from .../hrms-portal/.env`, `starting on 0.0.0.0:...`, `Ready`.

### Run commands against the live database

The database accepts connections from the internet on port 5432, so you can run the project's commands from your
own computer (or the dev VM) in a code checkout. Put the connection string into an **environment variable of your
current terminal** (never into a committed file; `.env` is git-ignored but a shell variable is safer):

```bash
cd india-hrms-portal
npm ci
# the password must be URL-encoded: node -e "console.log(encodeURIComponent(process.argv[1]))" 'the-password'
export DATABASE_URL='postgresql://solidin_0:<URL-ENCODED-PASSWORD>@dedi5557.your-server.de:5432/solidin_db0?sslmode=require'

npx prisma migrate status                                  # should say "Database schema is up to date!"
npm run admin:create -- --email jane@solidcam.in --name "Jane Doe"   # first Admin, prints a one-time temporary password
```

Alternatively run the same on the server over SSH from a code checkout there (needs `npm ci`, which is slow and
memory hungry on shared hosting; the developer-computer way is recommended).

Lost access (every Admin locked out)? `npm run admin:create -- --email jane@solidcam.in --name "Jane Doe" --reset`.

> The database port being open to the whole internet is a risk: the only protection is the database password.
> Keep it long and secret, never share the `.env`, and ask Hetzner (or check in konsoleH under *PostgreSQL*) whether
> access can be limited to the web server and your office address.

### Remove the four `@hrms.test` test users before real use

Do this **after** the first real Admin exists and has signed in once (the command refuses to run otherwise, so you
cannot lock yourself out). From a developer computer with `DATABASE_URL` exported as above:

```bash
npm run users:remove-test              # shows which accounts it would remove
npm run users:remove-test -- --yes     # deletes them (audit entries are kept)
```

If you prefer not to delete them: sign in as the real Admin, open **Users and access** and **Deactivate** each
`@hrms.test` account instead.

### Back up the database

Hetzner may keep its own backups of the Webhosting database (not verified, check konsoleH > *PostgreSQL* or ask
support). Additionally take your own from any computer that has the PostgreSQL client (version 15 or newer):

```bash
pg_dump --no-owner -Fc "$DATABASE_URL" > hrms-$(date +%F).dump
```

---

## 5. Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| `team.solidcam.in` does not open at all ("server not found") | The DNS record is missing or not yet spread. Do Step A and wait; test with `ping team.solidcam.in`. |
| Browser warns "connection not private" | The certificate is not issued yet. Do Step C after DNS works. |
| Hetzner placeholder or the old empty page instead of the portal | Node.js is not enabled for the **subdomain** `team.solidcam.in`, or the settings were not saved. Re-check Step B and press Save/Enable. |
| 502 / 503 / "Bad gateway" right after activating | The app is still starting (wait 30 seconds), or it crashed: open `hrms-portal/logs/app.log` and read the last lines. |
| The log says `Missing required setting(s): DATABASE_URL, AUTH_SECRET` | `hrms-portal/.env` is missing or in the wrong place. It must be exactly `hrms-portal/.env` (one level above `app/`). The deploy script prints a warning if it is missing. |
| The log says `EADDRINUSE` (port in use) | Another process of your account already holds the port. Press Restart in konsoleH; if it persists, add the environment variable `PORT` with another number (for example `3217`) in the Node.js menu, and ask Hetzner support which port the Node.js proxy forwards to. |
| Site loads but konsoleH shows an error / page is blank and the log is quiet | The port the app listens on is not the one Hetzner forwards to. Look at the first lines of `app.log` for `starting on 0.0.0.0:<port>`, and ask Hetzner support which port or socket the Node.js feature expects; then set that value as the environment variable `PORT`. (`start.js` also accepts `--port 1234` as an argument.) |
| `/api/health` says `{"status":"error"}` | The database is not reachable or the password in `.env` is wrong. Test from a computer: `npx prisma migrate status` with the same `DATABASE_URL`. |
| Log says `Out of memory` / the app is killed repeatedly | Raise the memory limit in the Node.js menu (Step B). |
| "Invalid email or password" for a test user | The test users are only meant for development; use the real Admin. |
| Login works but you are sent back to the login page | You are on `http://`; use `https://` (the cookie is Secure) or finish Step C. |
| `deploy.sh`: "Could not log in" | Wrong password, or you are on port 22. The script uses 222 by default; `HRMS_SSH_PORT` overrides it. |
| `deploy.sh`: "Bundle not found" | You used `--skip-build` before building once. Run it without `--skip-build`. |
| After an update the old version still shows | The Node process was not restarted. Re-run the deploy (it restarts over SSH), or `kill` the account's `node` process over SSH port 222; systemd starts a new one from `app/` on the next request. konsoleH Restart is the fallback. |
| Something else | Copy the last 50 lines of `hrms-portal/logs/app.log` (they contain no passwords) and send them to the developer. |

---

## 6. How it works (reference)

- `npm run build:webhosting` sets `NEXT_OUTPUT=standalone`, which makes Next.js write a self-contained server
  (`server.js` plus only the packages it needs, including the generated Prisma client, `pg`, `bcryptjs` and
  `jose`). The normal `npm run build` and `next start` (VPS, local) are unchanged.
- `deploy/webhosting/start.js` is the file konsoleH runs. It loads `.env`, checks the required settings, binds to
  `PORT` (default 3000) on `0.0.0.0` (the server's own `HOSTNAME` variable is ignored on purpose) and starts
  `server.js`. Real environment variables set in konsoleH override the `.env` file.
- `deploy/webhosting/build-bundle.sh` builds and assembles the bundle in `dist/webhosting/bundle/` (ignored by git),
  removes image-optimisation binaries (the portal only uses an SVG logo) and refuses to finish if an `.env` file got
  into the bundle.
- `deploy/webhosting/deploy.sh` uploads and switches versions as described in Section 4. Settings by environment
  variable: `HRMS_SSH_HOST`, `HRMS_SSH_PORT` (222), `HRMS_SSH_USER`, `HRMS_REMOTE_DIR` (`hrms-portal`),
  `HRMS_SSH_KEY`, `SSH_PASSWORD`, `HRMS_NO_RSYNC`, `HRMS_PUBLIC_URL`.
- Optional: Hetzner also allows running a Node.js app without the konsoleH menu (`echo 24 > ~/.nodeversion` and
  your own process). That is not used here, because the konsoleH menu keeps the app running and wires the domain
  to it.

# Deploying the India HRMS portal to https://team.solidcam.in

> **Primary option: your existing Hetzner Webhosting.** No extra server is needed: the portal runs from the
> Node.js menu of konsoleH on the account you already have. See
> **[DEPLOYMENT_HETZNER_WEBHOSTING.md](DEPLOYMENT_HETZNER_WEBHOSTING.md)** (build here, upload with
> `bash deploy/webhosting/deploy.sh`). This VPS guide stays as the **alternative** if the shared hosting turns out
> not to be enough (memory, no Node.js menu).

This guide is written for someone who has **never set up a server**. Follow the steps in order. Nothing here
needs programming knowledge; you copy and paste commands. Plan for about 45 minutes the first time, most of it
waiting (DNS, the build).

**What you end up with:** one small Linux server (a VPS) that runs the portal, its own PostgreSQL database,
and automatic HTTPS (a padlock) for `team.solidcam.in`. The server restarts the portal by itself after a
reboot, and the database is backed up every night.

```
Browser --HTTPS--> Caddy (web server, free certificate) --> HRMS app (Next.js, port 3000, local only) --> PostgreSQL (local only)
```

> **Honest note on testing.** `deploy/setup-server.sh` could only be syntax-checked and linted (`bash -n`,
> `shellcheck`) here. It was **not** run start-to-finish on a real, fresh server, because that needs a server
> and DNS that only you control. Its pieces were tested separately: the app in production mode, the first-Admin
> script, backup and restore, the systemd unit file and the Caddy configuration. If any step prints an error,
> copy the whole output and send it to the developer, we will fix the script. The script is safe to run
> again after a failure.

> **Important.** The shared Hetzner PostgreSQL database (`solidin_db0`) is for **development and testing
> only**. It contains the four test users (`@hrms.test`). **Do not use it for production.** The setup script
> installs a fresh, empty PostgreSQL on the new server. (On the Hetzner Webhosting route the database `solidin_db0` *is* used as the production database, after the test users are removed; see DEPLOYMENT_HETZNER_WEBHOSTING.md.)

---

## What you need

| Item | Details |
|---|---|
| A server (VPS) | Hetzner Cloud, **Ubuntu 24.04** (22.04 also works), **at least 2 GB RAM** (any shared-vCPU type with 2 GB RAM; Hetzner renames the types from time to time), about 4-5 EUR per month. Shared web hosting cannot run this app (it needs Node.js). |
| The domain name | `team.solidcam.in`. DNS for `solidcam.in` is managed at Hetzner (konsoleH / DNS console). You need to be able to add an **A record**. |
| Access to the code | The private GitHub repository `mihirp99/india-hrms-portal` and a read-only access token (Step 3). |
| The first Admin | The work email and full name of the person who will manage users (for example the HR head). |
| A computer with a terminal | macOS/Linux Terminal, or Windows PowerShell (Windows 10/11 has `ssh` built in). |

---

## Step 1 - Create the server and add your SSH key

An **SSH key** is a safer replacement for a password when you log in to the server.

1. On your computer, create a key if you do not have one. In a terminal run
   `ssh-keygen -t ed25519 -C "hrms-server"` and press Enter for every question. Then show the **public** key:
   - macOS / Linux: `cat ~/.ssh/id_ed25519.pub`
   - Windows PowerShell: `type $env:USERPROFILE\.ssh\id_ed25519.pub`

   Copy the single line that starts with `ssh-ed25519`. (Never share the file without `.pub`.)
2. Sign in to https://console.hetzner.cloud, create a project (for example "SolidCAM HRMS") and click
   **Add Server**:
   - Location: any (Nuremberg / Falkenstein / Helsinki are fine; there is no India location, latency is acceptable for an HR portal).
   - Image: **Ubuntu 24.04**.
   - Type: **at least 2 GB RAM** (a cheap shared-vCPU type, the smallest with 2 GB). Smaller servers run out of memory while building.
   - Networking: keep **IPv4** enabled (you need it for the DNS record).
   - SSH keys: **Add SSH key**, paste the public key.
   - Backups (optional, +20%): a Hetzner snapshot backup of the whole server is a good extra on top of the nightly database backup.
3. Click **Create & Buy now**. Note the server's **IPv4 address** (for example `203.0.113.10`).
4. Test that you can log in: `ssh root@203.0.113.10` (use your IP). Answer `yes` to the fingerprint question.
   You should get a prompt like `root@hrms:~#`. Leave this window open.

## Step 2 - Point `team.solidcam.in` at the server (DNS)

1. Open the Hetzner DNS console / konsoleH for the domain `solidcam.in` and add this record:

   | Type | Name | Value | TTL |
   |---|---|---|---|
   | **A** | `team` | the server's IPv4 address | 300 (or the default) |

   Do not change any other records (the website and the e-mail of `solidcam.in` use them).
2. Check from your computer (not the server) that the name resolves:

   ```
   nslookup team.solidcam.in
   ```

   The answer must show your server's IP. It usually takes from a few minutes up to an hour. If it still shows
   "can't find", or an old address, wait and try again. **You can continue with Step 3 meanwhile**, but HTTPS
   only starts working once this resolves correctly.

## Step 3 - Give the server read access to the private GitHub repository

The server needs to download (clone) the code. We use a **fine-grained personal access token** that can only
read this one repository.

1. On GitHub, sign in as the owner of the repository (`mihirp99`) and go to
   **Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token**.
2. Token name: `hrms-server-readonly`. Expiration: choose a date (for example 1 year; set a calendar reminder to renew it).
3. **Repository access: Only select repositories** and pick `india-hrms-portal`.
4. **Permissions > Repository permissions > Contents: Read-only**. (Metadata read-only is added automatically.) Nothing else.
5. Click **Generate token** and copy it (it looks like `github_pat_...`). GitHub shows it only once. Treat it
   like a password: never put it in chat, e-mail or in the code.

If the repository later moves to a GitHub organisation, the token and the server's remote address must be
updated, see "If the repository moves" below.

## Step 4 - Download the code and run the setup script

On the server (the `ssh root@...` window from Step 1):

```bash
apt-get update && apt-get install -y git
git clone https://PASTE_TOKEN_HERE@github.com/mihirp99/india-hrms-portal.git /opt/hrms
cd /opt/hrms
DOMAIN=team.solidcam.in ADMIN_EMAIL="first.admin@solidcam.in" ADMIN_NAME="First Admin" bash deploy/setup-server.sh
```

Replace `PASTE_TOKEN_HERE`, the e-mail and the name. Keep the quotation marks, and avoid quotes inside the name.

What the script does (it prints numbered steps `1/9` to `9/9`; the build step takes a few minutes):

1. Installs Node.js 22, PostgreSQL, Caddy and a firewall, and turns on automatic security updates.
2. Adds a 2 GB swap file if the server has less than 3 GB RAM (so the build does not run out of memory).
3. Creates a locked-down system user `hrms` that runs the portal (and gives it ownership of `/opt/hrms`).
4. Creates the database `hrms` and a database user with a random password, and writes `/opt/hrms/.env` with
   a random `AUTH_SECRET`, `APP_URL=https://team.solidcam.in` and `SHOW_TEST_LOGINS="false"`. The file is readable only by the `hrms` user. If `.env` already exists it is kept.
5. Installs the dependencies and builds the portal.
6. Creates the database tables (`prisma migrate deploy`). No test users are created.
7. Installs and starts the `hrms` service and configures Caddy for your domain.
8. Opens only ports 22 (SSH), 80 and 443 in the firewall, and schedules the nightly backup.
9. Checks that the portal answers, creates the **first Admin** and prints a **temporary password**, then compares the DNS answer with the server's IP.

**Copy the temporary password from the screen now.** It is shown only once and is not stored anywhere in
readable form. If you lose it, see "Break-glass admin recovery".

If the final message says the DNS name does not point at this server yet, do Step 2 and wait. Caddy gets the
HTTPS certificate by itself within a few minutes after DNS is correct (nothing else to do).

## Step 5 - First sign-in

1. Open https://team.solidcam.in in a browser. You should see the SolidCAM sign-in page with a padlock and **no** "test login" buttons.
2. Sign in with the Admin's e-mail and the temporary password.
3. The portal immediately asks for a new password: enter the temporary password again, then choose a personal
   one (at least 10 characters with upper-case, lower-case and a number). You land on the Admin dashboard.

Share the temporary password with the Admin through a private channel only.

## Step 6 - Add the real users

1. Open **User & access management** in the left menu and click **Add user**.
2. Enter name, work e-mail and role (Admin, HR, Finance or Staff). The portal shows a temporary password
   **once**; send it to that person privately. They must choose their own at first sign-in.
3. Create a **second Admin** (the page warns when only one exists) so access can always be managed even if one
   person is unavailable.
4. Every sign-in, failed sign-in and account change is recorded under **Audit trail**.

---

## Updating to a new version

When developers publish a new version to GitHub `main`, run on the server as root:

```bash
bash /opt/hrms/deploy/update.sh
```

It backs up the database, pulls the code, installs and builds, applies database changes, restarts the portal
and checks that it is healthy. The old version keeps running until the build has succeeded. Expect about one minute of
unavailability at the restart.

### Rolling back

If an update misbehaves, the script prints the previous version number (a short commit id). To go back:

```bash
cd /opt/hrms
runuser -u hrms -- git checkout PREVIOUS_ID
runuser -u hrms -- env HOME=/home/hrms bash -c 'npm ci && npm run build'
systemctl restart hrms
```

Later, to return to normal updates: `runuser -u hrms -- git checkout main` and run `update.sh` again.
Database changes are **not** undone by this; if an update changed the database and you must undo that too,
restore the backup that `update.sh` took just before (see "Restoring a backup") and ask the developer for help.

### If the repository moves

If the repository is moved to another GitHub account or organisation, create a new read-only token there and run:

```bash
runuser -u hrms -- git -C /opt/hrms remote set-url origin https://NEW_TOKEN@github.com/NEW_OWNER/NEW_REPO.git
```

(Run it as the `hrms` user, as shown; Git refuses to work in that folder as another user.) The token sits in
`/opt/hrms/.git/config`, which only the `hrms` user (and root) can read. When a token expires, use the same command with a new token.

---

## Backups

- **What:** a full database dump, every night at **02:30** server time, written by `/opt/hrms/deploy/backup.sh`
  to `/var/backups/hrms/hrms-YYYYMMDD-HHMMSS.sql.gz` (readable by root only). `update.sh` makes one too.
- **How long:** the last **14 days** are kept; older files are deleted automatically. Log: `/var/log/hrms-backup.log`.
- **Run one now:** `bash /opt/hrms/deploy/backup.sh`
- **Keep a copy off the server** (a backup on the same server does not protect against losing the server).
  From **your own computer**, for example weekly:

  ```bash
  scp root@SERVER_IP:/var/backups/hrms/hrms-*.sql.gz ./hrms-backups/
  ```

  Also consider turning on Hetzner's server backups (Cloud Console > server > Backups).

### Restoring a backup

Practise this once on a calm day. On the server, as root:

```bash
systemctl stop hrms
runuser -u postgres -- psql -c "DROP DATABASE hrms"
runuser -u postgres -- createdb -O hrms hrms
(echo "SET ROLE hrms;"; gunzip -c /var/backups/hrms/hrms-YYYYMMDD-HHMMSS.sql.gz) | runuser -u postgres -- psql -q -v ON_ERROR_STOP=1 hrms
systemctl start hrms
```

The `SET ROLE hrms;` line makes the restored tables belong to the portal's database user (the backup does not
store owners); without it the portal could not read them.

To check a backup **without** touching the live data, restore it into a scratch database
(`runuser -u postgres -- createdb -O hrms hrms_test`, restore into `hrms_test` with the same command, check it, then
`runuser -u postgres -- dropdb hrms_test`).

## Break-glass admin recovery

If every Admin is locked out or has forgotten the password, create or reset an Admin from the server (this
needs server access, so it is safe by design). As root:

```bash
runuser -u hrms -- env HOME=/home/hrms bash -c 'cd /opt/hrms && npm run admin:create -- --email admin@solidcam.in --name "Admin Name" --reset'
```

- Without `--reset` it creates a **new** Admin and refuses if the e-mail already exists.
- With `--reset` it gives an existing person Admin access again, unlocks the account and prints a new
  temporary password (shown once). They must choose their own at the next sign-in.
- The action is written to the audit trail.

## Useful commands (run as root on the server)

| Task | Command |
|---|---|
| Is the portal running? | `systemctl status hrms` |
| Last 100 log lines | `journalctl -u hrms -n 100 --no-pager` |
| Follow the log live | `journalctl -u hrms -f` |
| Restart the portal | `systemctl restart hrms` |
| Restart the web server (HTTPS) | `systemctl restart caddy` |
| Web server log (certificate problems) | `journalctl -u caddy -n 100 --no-pager` |
| Quick health check | `curl http://127.0.0.1:3000/api/health` (answers `{"status":"ok"}`) |
| Firewall status | `ufw status` |
| Disk / memory | `df -h` and `free -h` |
| Settings file (secrets, do not share) | `/opt/hrms/.env` |

After editing `/opt/hrms/.env`, run `systemctl restart hrms`.

## Security checklist

- [ ] **SSH keys only.** After you confirmed key login works, disable password login: create the file
  `/etc/ssh/sshd_config.d/99-hrms.conf` containing `PasswordAuthentication no` and `PermitRootLogin prohibit-password`, then run `systemctl restart ssh`. (Keep your current window open and test a **new** login before closing it.)
- [ ] **Firewall:** only ports 22, 80 and 443 are open (set up by the script). Check with `ufw status`. The database and the app listen on `127.0.0.1` only and are not reachable from the internet.
- [ ] **Automatic security updates** are installed by the script (`unattended-upgrades`). Once a month, run `apt-get update && apt-get upgrade -y` and reboot if asked.
- [ ] **No test users in production.** The production database starts empty and `SHOW_TEST_LOGINS` is `"false"`. Never run `npm run db:seed` on the server. The shared Hetzner database (`solidin_db0`) holds test users and is for development only.
- [ ] **Rotate any password that was ever pasted into a chat or e-mail** (for example the shared database password and any test passwords). Change them at the provider; they must not be reused for production.
- [ ] **`.env` is private:** `ls -l /opt/hrms/.env` must show `-rw-------` and owner `hrms`. Never send it to anyone; never commit it.
- [ ] **GitHub token:** read-only, only this repository, with an expiry date. Revoke it on GitHub if the server is ever lost.
- [ ] **At least two Admins**, each with their own strong password. Remove or deactivate people who leave under User & access management.
- [ ] **Off-server backups** copied regularly (see Backups) and a restore practised once.

## Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| Browser says "can't reach this site" / the name does not resolve | The DNS A record is missing or has not spread yet. Check with `nslookup team.solidcam.in`; the IP must be the server's. |
| Browser warns about the certificate / HTTPS not issued | DNS is not pointing at this server yet (Let's Encrypt cannot verify it), or ports 80/443 are blocked. Fix DNS, check `ufw status` and any Hetzner Cloud firewall, then `systemctl restart caddy` and read `journalctl -u caddy -n 100 --no-pager`. |
| **502 Bad Gateway** | The portal is not running. `systemctl status hrms`, then `journalctl -u hrms -n 100 --no-pager`. Common causes: wrong `.env`, the database is down (`systemctl status postgresql`), or the build is missing (run `update.sh`). |
| Login page loops / immediately signs you out | `AUTH_SECRET` missing or changed, or you opened the site over plain `http://` (the session cookie is Secure and only works on `https://`). Use the https address; check `.env`; `systemctl restart hrms`. |
| "Invalid email or password" for the first Admin | The temporary password was mistyped or already changed. Use Break-glass admin recovery with `--reset`. |
| Account locked | 5 wrong passwords lock an account for 15 minutes. An Admin can unlock it in User & access management. |
| Build fails with "out of memory" / `Killed` | The server has too little RAM. Use a 2 GB or larger server (the script adds swap on small ones; check `free -h`). Run `bash deploy/setup-server.sh` again with the same variables. |
| `git clone` says "Authentication failed" / "Repository not found" | The token is wrong, expired, has no Contents read access, or is not scoped to `india-hrms-portal`. Create a new token (Step 3). |
| `setup-server.sh` stops with an error | Read the last lines, fix the cause if obvious and run the same command again (it is safe to repeat; it keeps an existing `.env`). Otherwise send the **whole output** to the developer. |
| Updates fail with "Not possible to fast-forward" | Someone changed files on the server. Do not edit files in `/opt/hrms` (except `.env`); ask the developer. |

## What the setup script installs (reference)

| File / place | Purpose |
|---|---|
| `/opt/hrms` | The code, owned by the `hrms` user. `.env` holds the secrets. |
| `/etc/systemd/system/hrms.service` | Runs `next start` on `127.0.0.1:3000` as the `hrms` user, restarts it if it crashes, starts it on boot. |
| `/etc/caddy/Caddyfile` | HTTPS for `team.solidcam.in`, proxies to the portal, adds the HSTS header, compression. |
| `/etc/cron.d/hrms-backup` | Nightly 02:30 backup. |
| `/var/backups/hrms` | Database backups (14 days). |
| `/swapfile` | 2 GB swap, only created on servers with less than 3 GB RAM. |

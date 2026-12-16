#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 22.04 / 24.04 server for the India HRMS portal.
# Safe to run again: it never overwrites an existing .env (so secrets and the database password stay).
#
# Run as root, from inside the cloned repository (see docs/DEPLOYMENT.md):
#   cd /opt/hrms
#   DOMAIN=team.solidcam.in ADMIN_EMAIL=you@solidcam.in ADMIN_NAME="Your Name" bash deploy/setup-server.sh
#
# What it does: installs Node.js 22, PostgreSQL, Caddy (automatic HTTPS) and a firewall; creates the
# database; writes .env with fresh secrets; builds the app; runs it as a system service that starts on
# boot; schedules a nightly database backup; creates the first Admin.
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_USER="hrms"
DB_NAME="hrms"
DB_USER="hrms"
PORT="3000"

log() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Run this as root (for example: sudo -i, then run the command again)."
[ -f "$APP_DIR/package.json" ] || die "Run this from the cloned repository (package.json not found in $APP_DIR)."
command -v apt-get >/dev/null || die "This script supports Ubuntu / Debian only."

DOMAIN="${DOMAIN:-}"
ADMIN_EMAIL="${ADMIN_EMAIL:-}"
ADMIN_NAME="${ADMIN_NAME:-}"
[ -n "$DOMAIN" ] || die "Set DOMAIN, for example DOMAIN=team.solidcam.in"
[ -n "$ADMIN_EMAIL" ] || die "Set ADMIN_EMAIL (the first Admin's work email)"
[ -n "$ADMIN_NAME" ] || die "Set ADMIN_NAME (the first Admin's full name)"

as_app() { runuser -u "$APP_USER" -- env HOME="/home/$APP_USER" "$@"; }

log "1/9 Installing system packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl ca-certificates gnupg git ufw openssl postgresql postgresql-contrib \
  debian-keyring debian-archive-keyring apt-transport-https unattended-upgrades

NODE_MAJOR="$(node -v 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/' || true)"
if [ -z "${NODE_MAJOR:-}" ] || [ "$NODE_MAJOR" -lt 22 ]; then
  log "Installing Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

if ! command -v caddy >/dev/null; then
  log "Installing Caddy (web server with automatic HTTPS)"
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

log "2/9 Making sure there is enough memory to build (adds a 2 GB swap file on small servers)"
TOTAL_MB="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)"
if [ "$TOTAL_MB" -lt 3000 ] && ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

log "3/9 Creating the service user"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin "$APP_USER"
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

log "4/9 Database and secrets"
if [ -f "$APP_DIR/.env" ]; then
  echo ".env already exists - keeping it (delete it only if you want brand-new secrets)."
else
  DB_PASS="$(openssl rand -hex 24)"
  AUTH_SECRET="$(openssl rand -base64 48 | tr -d '\n')"
  if runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1; then
    runuser -u postgres -- psql -v ON_ERROR_STOP=1 -c "ALTER ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASS}'"
  else
    runuser -u postgres -- psql -v ON_ERROR_STOP=1 -c "CREATE ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASS}'"
  fi
  if ! runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1; then
    runuser -u postgres -- createdb -O "$DB_USER" "$DB_NAME"
  fi
  (umask 077; cat > "$APP_DIR/.env" <<EOF
# Created by deploy/setup-server.sh on $(date -u +%F). Never commit or share this file.
DATABASE_URL="postgresql://${DB_USER}:${DB_PASS}@127.0.0.1:5432/${DB_NAME}"
AUTH_SECRET="${AUTH_SECRET}"
SESSION_HOURS="8"
APP_URL="https://${DOMAIN}"
SHOW_TEST_LOGINS="false"
EOF
  )
  chown "$APP_USER:$APP_USER" "$APP_DIR/.env"
  chmod 600 "$APP_DIR/.env"
fi

log "5/9 Installing dependencies and building the app (a few minutes)"
as_app bash -c "cd '$APP_DIR' && npm ci && npm run build"

log "6/9 Creating / updating the database tables"
as_app bash -c "cd '$APP_DIR' && npx prisma migrate deploy"

log "7/9 Installing the system service and the web server"
sed -e "s#__APP_DIR__#${APP_DIR}#g" -e "s#__APP_USER__#${APP_USER}#g" -e "s#__PORT__#${PORT}#g" \
  "$APP_DIR/deploy/hrms.service" > /etc/systemd/system/hrms.service
systemctl daemon-reload
systemctl enable hrms >/dev/null
systemctl restart hrms

sed -e "s#__DOMAIN__#${DOMAIN}#g" -e "s#__PORT__#${PORT}#g" "$APP_DIR/deploy/Caddyfile" > /etc/caddy/Caddyfile
systemctl enable caddy >/dev/null
systemctl restart caddy

log "8/9 Firewall and nightly backup"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null
chmod +x "$APP_DIR/deploy/backup.sh" "$APP_DIR/deploy/update.sh"
mkdir -p /var/backups/hrms && chmod 700 /var/backups/hrms
echo "30 2 * * * root ${APP_DIR}/deploy/backup.sh >> /var/log/hrms-backup.log 2>&1" > /etc/cron.d/hrms-backup
chmod 644 /etc/cron.d/hrms-backup

log "9/9 Checking the app and creating the first Admin"
for _ in $(seq 1 30); do
  curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1 && break
  sleep 2
done
curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null || die "The app did not start. See: journalctl -u hrms -n 80 --no-pager"
echo "App is running."

as_app bash -c "cd '$APP_DIR' && npm run --silent admin:create -- --email '${ADMIN_EMAIL}' --name '${ADMIN_NAME}'" \
  || echo "(The Admin was not created - see the message above. If the account already exists, that is fine.)"

SERVER_IP="$(curl -fsS -4 https://api.ipify.org 2>/dev/null || true)"
DNS_IP="$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk '{print $1; exit}' || true)"
echo
echo "------------------------------------------------------------------"
echo "Done. Next: make sure DNS for ${DOMAIN} points to this server."
echo "  This server's IP : ${SERVER_IP:-unknown}"
echo "  ${DOMAIN} resolves to: ${DNS_IP:-nothing yet}"
if [ -n "$SERVER_IP" ] && [ "$SERVER_IP" != "$DNS_IP" ]; then
  echo "  -> Add an A record  ${DOMAIN} -> ${SERVER_IP}  at your DNS provider. HTTPS starts by itself within minutes of it working."
fi
echo "Then open https://${DOMAIN} and sign in with the temporary password printed above."
echo "------------------------------------------------------------------"

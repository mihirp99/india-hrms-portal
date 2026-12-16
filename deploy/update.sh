#!/usr/bin/env bash
# Deploys the latest code from GitHub. Run as root on the server:
#   bash /opt/hrms/deploy/update.sh
# Takes a database backup first, then pulls, installs, builds, migrates and restarts.
# If something fails the previous version keeps running until the restart step.
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_USER="hrms"
PORT="3000"
as_app() { runuser -u "$APP_USER" -- env HOME="/home/$APP_USER" "$@"; }

[ "$(id -u)" -eq 0 ] || { echo "Run as root."; exit 1; }

echo "==> Backing up the database"
"$APP_DIR/deploy/backup.sh"

BEFORE="$(as_app git -C "$APP_DIR" rev-parse --short HEAD)"
echo "==> Pulling the latest code (currently at $BEFORE)"
as_app git -C "$APP_DIR" pull --ff-only
AFTER="$(as_app git -C "$APP_DIR" rev-parse --short HEAD)"

echo "==> Installing and building"
as_app bash -c "cd '$APP_DIR' && npm ci && npm run build"

echo "==> Applying database changes"
as_app bash -c "cd '$APP_DIR' && npx prisma migrate deploy"

echo "==> Restarting"
systemctl restart hrms
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
    echo "Updated $BEFORE -> $AFTER and the app is healthy."
    exit 0
  fi
  sleep 2
done
echo "The app did not come back. Previous version was $BEFORE; see 'Rolling back' in docs/DEPLOYMENT.md."
echo "Logs: journalctl -u hrms -n 80 --no-pager"
exit 1

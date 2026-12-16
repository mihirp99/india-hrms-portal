#!/usr/bin/env bash
# Nightly database backup (installed in cron by setup-server.sh). Keeps the last 14 days.
# Restore: see docs/DEPLOYMENT.md.
set -euo pipefail

DIR="/var/backups/hrms"
DB_NAME="${DB_NAME:-hrms}"
KEEP_DAYS="${KEEP_DAYS:-14}"

mkdir -p "$DIR"
chmod 700 "$DIR"
FILE="$DIR/${DB_NAME}-$(date +%Y%m%d-%H%M%S).sql.gz"

umask 077
TMP="$FILE.partial"
trap 'rm -f "$TMP"' EXIT
runuser -u postgres -- pg_dump --no-owner "$DB_NAME" | gzip > "$TMP"
mv "$TMP" "$FILE"
find "$DIR" -name "${DB_NAME}-*.sql.gz" -mtime +"$KEEP_DAYS" -delete
echo "$(date -u +%FT%TZ) backup written: $FILE ($(du -h "$FILE" | cut -f1))"

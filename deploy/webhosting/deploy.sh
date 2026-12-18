#!/usr/bin/env bash
# shellcheck disable=SC2029,SC2016
# Deploys the portal to Hetzner shared webhosting (konsoleH "Node.js" menu).
# Run it on a developer computer (macOS, Linux, Windows Git Bash/WSL) or on the dev VM:
#
#   bash deploy/webhosting/deploy.sh                # build, upload, switch to the new version
#   bash deploy/webhosting/deploy.sh --dry-run      # change nothing, show what would happen
#   bash deploy/webhosting/deploy.sh --skip-build   # upload the bundle that is already built
#   bash deploy/webhosting/deploy.sh --rollback     # switch back to the previous version
#
# What it does on the server (everything stays inside ONE folder, ~/$HRMS_REMOTE_DIR):
#   incoming/<id>/   the new version is uploaded here first (staging)
#   app/             the live version (konsoleH working directory = <folder>/app)
#   app.previous/    the version before that (kept for rollback)
#   .env, logs/      your settings and log file: never touched by a deployment
# Nothing outside that folder is read or changed (the existing solidcam.in website is not touched).
#
# Login (never stored in this file): either an SSH key (HRMS_SSH_KEY=/path/to/key or your ssh-agent),
# or the password in the environment variable SSH_PASSWORD. If neither is set and you are at a terminal,
# the password is asked for once.
#
# Settings (environment variables, all optional):
#   HRMS_SSH_HOST     default dedi5557.your-server.de
#   HRMS_SSH_PORT     default 222   (port 22 is only SFTP on Hetzner webhosting)
#   HRMS_SSH_USER     default solidin
#   HRMS_REMOTE_DIR   default hrms-portal   (relative to the server home folder)
#   HRMS_NO_RSYNC     set to 1 to upload with tar over ssh instead of rsync (automatic if rsync is missing)
#   HRMS_PUBLIC_URL   default https://team.solidcam.in   (only used for the final health check)
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BUNDLE_DIR="${BUNDLE_DIR:-$APP_DIR/dist/webhosting/bundle}"
SSH_HOST="${HRMS_SSH_HOST:-dedi5557.your-server.de}"
SSH_PORT="${HRMS_SSH_PORT:-222}"
SSH_USER="${HRMS_SSH_USER:-solidin}"
REMOTE_DIR="${HRMS_REMOTE_DIR:-hrms-portal}"
PUBLIC_URL="${HRMS_PUBLIC_URL:-https://team.solidcam.in}"

DRY_RUN=0
SKIP_BUILD=0
ROLLBACK=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --skip-build) SKIP_BUILD=1 ;;
    --rollback) ROLLBACK=1 ;;
    -h | --help) sed -n '3,/^set -euo/p' "${BASH_SOURCE[0]}" | sed '$d' | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $arg (try --help)" >&2; exit 2 ;;
  esac
done

say() { printf '==> %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
dry() { [ "$DRY_RUN" -eq 1 ]; }

# The remote folder must be a plain relative path made of safe characters, and must not be (inside)
# a folder that holds other things on the account. This is what keeps the deployment inside its own folder.
case "$REMOTE_DIR" in
  "" | /* | *..* | *//* | . | ./* | */. | */ | -*) die "HRMS_REMOTE_DIR must be a simple relative folder name like hrms-portal (got '$REMOTE_DIR')." ;;
esac
[[ "$REMOTE_DIR" =~ ^[A-Za-z0-9._/-]+$ ]] || die "HRMS_REMOTE_DIR may only contain letters, digits, . _ - and /."
case "${REMOTE_DIR%%/*}" in
  public_html | www_logs | vmail | .ssh | .tmp | .config | .cache | .local) die "HRMS_REMOTE_DIR must not be inside '${REMOTE_DIR%%/*}'." ;;
esac
[[ "$SSH_PORT" =~ ^[0-9]+$ ]] || die "HRMS_SSH_PORT must be a number."
[[ "$SSH_HOST" =~ ^[A-Za-z0-9.-]+$ ]] || die "HRMS_SSH_HOST looks wrong."
[[ "$SSH_USER" =~ ^[A-Za-z0-9._-]+$ ]] || die "HRMS_SSH_USER looks wrong."

command -v ssh >/dev/null || die "ssh is not installed."
if [ "$ROLLBACK" -eq 0 ] && [ "$SKIP_BUILD" -eq 0 ] && ! dry; then command -v npm >/dev/null || die "npm is not installed (needed to build)."; fi

WORK="$(mktemp -d "${TMPDIR:-/tmp}/hrms-deploy.XXXXXX")"
chmod 700 "$WORK"
cleanup() {
  if [ -S "$WORK/ctl" ]; then ssh -S "$WORK/ctl" -O exit -p "$SSH_PORT" "$SSH_USER@$SSH_HOST" >/dev/null 2>&1 || true; fi
  rm -rf "$WORK"
}
trap cleanup EXIT

SSH_OPTS=(-p "$SSH_PORT" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20 -o ServerAliveInterval=30
  -o ControlMaster=auto -o "ControlPath=$WORK/ctl" -o ControlPersist=120)
if [ -n "${HRMS_SSH_KEY:-}" ]; then
  [ -f "$HRMS_SSH_KEY" ] || die "HRMS_SSH_KEY file not found."
  SSH_OPTS+=(-i "$HRMS_SSH_KEY" -o IdentitiesOnly=yes)
elif [ -n "${SSH_PASSWORD:-}" ] || { [ -z "${SSH_AUTH_SOCK:-}" ] && [ -t 0 ]; }; then
  if [ -z "${SSH_PASSWORD:-}" ]; then
    read -r -s -p "SSH password for $SSH_USER@$SSH_HOST: " SSH_PASSWORD
    echo
  fi
  # ssh asks a helper program for the password; the helper reads it from a private temporary file
  # (deleted on exit). The password never appears on a command line.
  (umask 077; printf '%s' "$SSH_PASSWORD" >"$WORK/pw")
  unset SSH_PASSWORD
  printf '#!/bin/sh\ncat "%s/pw"\n' "$WORK" >"$WORK/askpass"
  chmod 700 "$WORK/askpass"
  export SSH_ASKPASS="$WORK/askpass" SSH_ASKPASS_REQUIRE=force DISPLAY="${DISPLAY:-:0}"
  SSH_OPTS+=(-o PreferredAuthentications=password -o PubkeyAuthentication=no)
fi

RSYNC_SSH="ssh ${SSH_OPTS[*]}"
remote() { ssh "${SSH_OPTS[@]}" "$SSH_USER@$SSH_HOST" "$@" </dev/null; }
remote_script() { ssh "${SSH_OPTS[@]}" "$SSH_USER@$SSH_HOST" sh -s -- "$@"; }

# Hetzner runs the app under systemd socket activation (LISTEN_FDS). Stopping the
# current node process is enough: the next request (or an immediate health check)
# starts a new one from the konsoleH working directory (hrms-portal/app). No konsoleH
# click is required. Set HRMS_SKIP_RESTART=1 to leave the old process running.
restart_remote_app() {
  if [ "${HRMS_SKIP_RESTART:-0}" = "1" ]; then
    say "Skipping process restart (HRMS_SKIP_RESTART=1). The old Node process is still running."
    return 0
  fi
  say "Restarting the Node.js process over SSH (systemd socket activation picks up the new app/)"
  remote_script <<'EOF'
set -eu
# Only our account's node processes. konsoleH starts them as bare "node".
pids="$(pgrep -u "$(id -un)" -x node || true)"
if [ -z "$pids" ]; then
  echo "No node process was running; the next request will start one."
  exit 0
fi
echo "Stopping node pid(s): $pids"
# Prefer a graceful stop so in-flight requests can finish.
# shellcheck disable=SC2086
kill -TERM $pids 2>/dev/null || true
i=0
while [ "$i" -lt 20 ]; do
  still="$(pgrep -u "$(id -un)" -x node || true)"
  [ -z "$still" ] && break
  i=$((i + 1))
  sleep 0.25
done
still="$(pgrep -u "$(id -un)" -x node || true)"
if [ -n "$still" ]; then
  echo "Forcing stop of: $still"
  # shellcheck disable=SC2086
  kill -KILL $still 2>/dev/null || true
fi
EOF
}

say "Server: $SSH_USER@$SSH_HOST:$SSH_PORT, folder ~/$REMOTE_DIR$(dry && echo '  (DRY RUN: nothing will be changed)')"
remote 'echo "connected as $(id -un), home $HOME, node $(node -v 2>/dev/null || echo missing)"' ||
  die "Could not log in. Check the password/key, and that the port is 222 (not 22)."

ROOT_SETUP='set -eu
root="$HOME/$1"
mkdir -p "$root/incoming" "$root/logs"
chmod 700 "$root"'

if [ "$ROLLBACK" -eq 1 ]; then
  say "Rolling back to the previous version"
  STATE="$(remote "cd \"\$HOME/$REMOTE_DIR\" 2>/dev/null && { [ -d app ] && echo has-app; [ -d app.previous ] && echo has-previous; } || true")"
  case "$STATE" in *has-app*has-previous*) ;; *) die "Nothing to roll back to (need both app/ and app.previous/ on the server)." ;; esac
  if dry; then say "Would swap app/ and app.previous/ in ~/$REMOTE_DIR"; exit 0; fi
  remote_script "$REMOTE_DIR" <<'EOF'
set -eu
cd "$HOME/$1"
mv app app.rolledback
mv app.previous app
mv app.rolledback app.previous
EOF
  restart_remote_app
  if command -v curl >/dev/null; then
    sleep 1
    code="$(curl -s -o /dev/null -m 15 -w '%{http_code}' "$PUBLIC_URL/api/health" 2>/dev/null || true)"
    echo "Health after rollback restart: HTTP ${code:-none} (expect 200 and {\"status\":\"ok\"})"
  fi
  exit 0
fi

if [ "$SKIP_BUILD" -eq 0 ] && ! dry; then
  say "Building the bundle"
  BUNDLE_DIR="$BUNDLE_DIR" bash "$APP_DIR/deploy/webhosting/build-bundle.sh"
fi
if [ ! -f "$BUNDLE_DIR/server.js" ] || [ ! -f "$BUNDLE_DIR/start.js" ]; then
  if dry; then
    say "No built bundle at $BUNDLE_DIR yet (a real run would build it first). Showing the server side only."
    remote "ls -la \"\$HOME/$REMOTE_DIR\" 2>&1 | head -20; echo; [ -f \"\$HOME/$REMOTE_DIR/.env\" ] && echo '.env present on server' || echo '.env NOT present on server yet'"
    exit 0
  fi
  die "Bundle not found at $BUNDLE_DIR (run without --skip-build)."
fi
if find "$BUNDLE_DIR" -name '.env*' -not -path '*/node_modules/*' | grep -q .; then
  die "The bundle contains an .env file. Refusing to upload secrets; rebuild the bundle."
fi

SHA="$(git -C "$APP_DIR" rev-parse --short HEAD 2>/dev/null || echo nogit)"
ID="$(date -u +%Y%m%d%H%M%S)-$SHA"
say "Release $ID ($(du -sh "$BUNDLE_DIR" | cut -f1))"

USE_RSYNC=0
if [ -z "${HRMS_NO_RSYNC:-}" ] && command -v rsync >/dev/null && remote 'command -v rsync' >/dev/null 2>&1; then USE_RSYNC=1; fi

if dry; then
  remote "ls -la \"\$HOME/$REMOTE_DIR\" 2>&1 | head -20; echo; [ -f \"\$HOME/$REMOTE_DIR/.env\" ] && echo '.env present on server' || echo '.env NOT present on server yet (create it before the first start)'"
  if [ "$USE_RSYNC" -eq 1 ]; then
    say "Would upload with rsync into ~/$REMOTE_DIR/incoming/$ID/ (rsync dry run below, summary only)"
    rsync -az --dry-run --stats -e "$RSYNC_SSH" "$BUNDLE_DIR/" "$SSH_USER@$SSH_HOST:$REMOTE_DIR/incoming/$ID/" 2>/dev/null |
      grep -E 'Number of (regular )?files|Total file size' || true
  else
    say "Would upload with tar over ssh into ~/$REMOTE_DIR/incoming/$ID/ (rsync not available on both sides)"
  fi
  say "Would then move app/ to app.previous/ and incoming/$ID/ to app/. Dry run finished, nothing changed."
  exit 0
fi

remote_script "$REMOTE_DIR" <<<"$ROOT_SETUP"

say "Uploading into ~/$REMOTE_DIR/incoming/$ID/"
if [ "$USE_RSYNC" -eq 1 ]; then
  rsync -az --delete -e "$RSYNC_SSH" "$BUNDLE_DIR/" "$SSH_USER@$SSH_HOST:$REMOTE_DIR/incoming/$ID/"
else
  echo "    (rsync is not available on both sides, using tar over ssh)"
  remote "mkdir -p \"\$HOME/$REMOTE_DIR/incoming/$ID\""
  tar -C "$BUNDLE_DIR" -czf - . | ssh "${SSH_OPTS[@]}" "$SSH_USER@$SSH_HOST" "tar -xzf - -C \"\$HOME/$REMOTE_DIR/incoming/$ID\""
fi

say "Checking the upload"
remote "cd \"\$HOME/$REMOTE_DIR/incoming/$ID\" && [ -f server.js ] && [ -f start.js ] && [ -f .next/BUILD_ID ] && [ -d .next/static ] && [ -d node_modules/next ]" ||
  die "The upload on the server is incomplete. The live version was NOT changed."

if remote "[ -f \"\$HOME/$REMOTE_DIR/.env\" ]"; then
  remote "chmod 600 \"\$HOME/$REMOTE_DIR/.env\""
else
  echo "WARNING: ~/$REMOTE_DIR/.env does not exist on the server yet. The app will not start without it (see docs/DEPLOYMENT_HETZNER_WEBHOSTING.md)."
fi

say "Switching to the new version"
remote_script "$REMOTE_DIR" "$ID" <<'EOF'
set -eu
cd "$HOME/$1"
id="$2"
rm -rf app.previous
if [ -d app ]; then mv app app.previous; fi
if ! mv "incoming/$id" app; then
  if [ -d app.previous ]; then mv app.previous app; fi
  echo "Switch failed, the old version was put back." >&2
  exit 1
fi
find incoming -mindepth 1 -maxdepth 1 -type d -exec rm -rf {} + 2>/dev/null || true
echo "live: $(head -1 app/VERSION 2>/dev/null)   previous: $( [ -d app.previous ] && head -1 app.previous/VERSION 2>/dev/null || echo none)"
EOF

restart_remote_app

cat <<EOF

Uploaded, switched and restarted over SSH.
Check: $PUBLIC_URL/api/health  (should answer {"status":"ok"})
To undo this release: bash deploy/webhosting/deploy.sh --rollback
(konsoleH is not needed for normal deploys; systemd socket activation starts the new process.)
EOF

if command -v curl >/dev/null; then
  # First request after the kill starts the new process via the systemd socket.
  sleep 1
  code="$(curl -s -o /dev/null -m 15 -w '%{http_code}' "$PUBLIC_URL/api/health" 2>/dev/null || true)"
  echo "Health after restart: HTTP ${code:-none}"
  if [ "${code:-}" != "200" ]; then
    echo "WARNING: health check did not return 200. Check ~/hrms-portal/logs/app.log on the server, or ask Michael to press Restart in konsoleH once."
  fi
fi

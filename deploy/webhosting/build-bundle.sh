#!/usr/bin/env bash
# Builds the portal on THIS computer and assembles a self-contained folder for Hetzner shared webhosting
# (nothing is built on the server, it has little memory).
#
#   bash deploy/webhosting/build-bundle.sh            -> dist/webhosting/bundle/
#
# The bundle contains: server.js + start.js, .next (server code and static files), public, and only the
# node_modules the server needs at run time. It never contains .env files, tests, scripts or sources.
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OUT_DIR="${BUNDLE_DIR:-$APP_DIR/dist/webhosting/bundle}"
cd "$APP_DIR"

if [ ! -d node_modules ]; then
  echo "==> Installing dependencies (npm ci)"
  npm ci
fi

echo "==> Generating the database client"
npx prisma generate >/dev/null

echo "==> Building (standalone output)"
npm run build:webhosting

STANDALONE=".next/standalone"
[ -f "$STANDALONE/server.js" ] || { echo "Build did not produce $STANDALONE/server.js" >&2; exit 1; }

echo "==> Assembling $OUT_DIR"
rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"
cp -a "$STANDALONE/." "$OUT_DIR/"
mkdir -p "$OUT_DIR/.next"
cp -a .next/static "$OUT_DIR/.next/static"
if [ -d public ]; then cp -a public "$OUT_DIR/public"; fi
cp deploy/webhosting/start.js "$OUT_DIR/start.js"

# Secrets and local settings must never travel inside the bundle.
find "$OUT_DIR" -name '.env*' -not -path '*/node_modules/*' -delete
# Image optimisation (sharp, ~45 MB of native code) is not used: the only image is an SVG logo.
rm -rf "$OUT_DIR/node_modules/sharp" "$OUT_DIR/node_modules/@img"
# Not needed at run time.
find "$OUT_DIR" -name '*.map' -delete
find "$OUT_DIR" -name '*.md' -path '*/node_modules/*' -delete

git -C "$APP_DIR" rev-parse --short HEAD >"$OUT_DIR/VERSION" 2>/dev/null || echo "unknown" >"$OUT_DIR/VERSION"
date -u +%FT%TZ >>"$OUT_DIR/VERSION"

for required in start.js server.js .next/BUILD_ID .next/static public/solidcam-logo.svg; do
  [ -e "$OUT_DIR/$required" ] || { echo "Bundle is missing $required" >&2; exit 1; }
done
if find "$OUT_DIR" -name '.env*' | grep -q .; then echo "Bundle contains an .env file, aborting" >&2; exit 1; fi

echo "==> Done: $OUT_DIR ($(du -sh "$OUT_DIR" | cut -f1), $(find "$OUT_DIR" -type f | wc -l) files)"
echo "    Test it:  cd $OUT_DIR && DATABASE_URL=... AUTH_SECRET=... PORT=3200 node start.js"

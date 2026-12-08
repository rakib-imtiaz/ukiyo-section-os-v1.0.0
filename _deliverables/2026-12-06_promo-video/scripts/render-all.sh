#!/usr/bin/env bash
# Render the three video tracks (no audio) one after another, concurrency 2 (set in remotion.config.ts).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p out
for id in ${@:-Main16x9 Main9x16 Teaser9x16}; do
  echo "== $id $(date +%T)"
  npx remotion render "$id" "out/$id-video.mp4" --concurrency=2 --muted --timeout=120000 --log=warn
done
echo "== done $(date +%T)"

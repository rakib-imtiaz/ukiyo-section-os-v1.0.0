#!/usr/bin/env bash
# Render the v2 video tracks (no audio) one after another, concurrency 2 (remotion.config.ts).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p out/v2
for id in ${@:-V2Main16x9 V2Main9x16HookA V2Main9x16HookB V2Main9x16HookC V2Teaser9x16}; do
  echo "== $id $(date +%T)"
  npx remotion render "$id" "out/v2/$id.mp4" --concurrency=2 --muted --timeout=120000 --log=warn
done
echo "== done $(date +%T)"

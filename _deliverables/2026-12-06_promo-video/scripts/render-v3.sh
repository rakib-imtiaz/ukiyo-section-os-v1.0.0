#!/usr/bin/env bash
# Render the v3 video tracks (no audio) one after another, concurrency 2 (remotion.config.ts).
# Entry point: src/v3/index.ts (v1/v2 stay in src/index.ts).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p out/v3
for id in ${@:-V3Main16x9 V3Main9x16HookB V3Teaser9x16}; do
  echo "== $id $(date +%T)"
  npx remotion render src/v3/index.ts "$id" "out/v3/$id.mp4" --concurrency=2 --muted --timeout=120000 --log=warn
done
echo "== done $(date +%T)"

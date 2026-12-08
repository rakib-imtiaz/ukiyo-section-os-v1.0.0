#!/usr/bin/env bash
# QA for the finished v3 files: duration, streams, loudness (ffmpeg loudnorm, measure only) and a
# 1-frame-per-second contact sheet of each film in qa-v3/ (frames go to a temp folder).
set -uo pipefail
cd "$(dirname "$0")/.."
TMP=${QA_TMP:-$(mktemp -d)}
mkdir -p qa-v3
FFB=node_modules/@remotion/compositor-win32-x64-msvc
for f in Manasites-Promo-*-v3.mp4; do
  echo "== $f ($(du -h "$f" | cut -f1))"
  $FFB/ffprobe.exe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate,sample_rate,channels -of compact "$f"
  $FFB/ffmpeg.exe -hide_banner -nostats -i "$f" -map 0:a -af loudnorm=I=-14:TP=-1.5:print_format=summary -f null - 2>&1 | grep -E "Input Integrated|Input True Peak|Input LRA"
done
# Remotion's ffmpeg has no fps/tile filters: one frame per second with -r 1, tiled by scripts/sheet.py.
for f in Manasites-Promo-2026-12-07-16x9-v3.mp4 Manasites-Promo-2026-12-07-9x16-hookB-v3.mp4 Manasites-Promo-Teaser-2026-12-07-9x16-v3.mp4; do
  base=$(basename "$f" .mp4)
  rm -rf "$TMP/$base" && mkdir -p "$TMP/$base"
  $FFB/ffmpeg.exe -hide_banner -loglevel error -y -i "$f" -vf scale=480:-2 -r 1 "$TMP/$base/%03d.jpg"
  python -I scripts/sheet.py "$TMP/$base" "qa-v3/$base-sheet.jpg" 8 240 > /dev/null
done
rm -rf "$TMP"
echo "sheets in qa-v3/"

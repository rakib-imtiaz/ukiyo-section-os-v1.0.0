#!/usr/bin/env bash
# QA for the finished v2 files: duration, streams, loudness (ffmpeg loudnorm, measure only) and a
# 1-frame-per-second contact sheet of each file into the job tmp folder.
set -uo pipefail
cd "$(dirname "$0")/.."
QA=C:/Users/USER/.claude/jobs/56a32334/tmp/qa-v2
mkdir -p "$QA"
for f in Manasites-Promo-*-v2.mp4; do
  echo "== $f ($(du -h "$f" | cut -f1))"
  node_modules/@remotion/compositor-win32-x64-msvc/ffprobe.exe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate,sample_rate,channels -of compact "$f"
  node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe -hide_banner -nostats -i "$f" -map 0:a -af loudnorm=I=-14:TP=-1.5:print_format=summary -f null - 2>&1 | grep -E "Input Integrated|Input True Peak|Input LRA"
done
# Remotion's ffmpeg has no fps/tile filters: one frame per second with -r 1, tiled by scripts/sheet.py.
for f in Manasites-Promo-2026-12-06-16x9-v2.mp4 Manasites-Promo-2026-12-06-9x16-hookA-v2.mp4 Manasites-Promo-2026-12-06-9x16-hookB-v2.mp4 Manasites-Promo-2026-12-06-9x16-hookC-v2.mp4 Manasites-Promo-Teaser-2026-12-06-9x16-v2.mp4; do
  base=$(basename "$f" .mp4)
  rm -rf "$QA/$base" && mkdir -p "$QA/$base"
  node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe -hide_banner -loglevel error -y -i "$f" -vf scale=480:-2 -r 1 "$QA/$base/%03d.jpg"
  python -I scripts/sheet.py "$QA/$base" "$QA/$base-sheet.jpg" 8 240 > /dev/null
done
echo "sheets in $QA"

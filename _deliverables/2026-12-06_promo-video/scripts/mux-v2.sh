#!/usr/bin/env bash
# Mux the v2 video tracks with their audio (Remotion's bundled ffmpeg).
# Inputs: out/v2/<Comp>.mp4 (scripts/render-v2.sh), audio/v2/*.wav (scripts/mix_v2.py)
set -euo pipefail
cd "$(dirname "$0")/.."
FF=node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe  # Remotion's bundled ffmpeg
mux () { # video audio output
  $FF -hide_banner -loglevel error -y -i "$1" -i "$2" -map 0:v:0 -map 1:a:0 -c:v copy \
      -c:a aac -b:a 256k -ar 48000 -ac 2 -shortest -movflags +faststart "$3"
  echo "wrote $3"
}
P=Manasites-Promo-2026-12-06
mux out/v2/V2Main16x9.mp4      audio/v2/main-a-music.wav   $P-16x9-v2.mp4
mux out/v2/V2Main9x16HookA.mp4 audio/v2/main-a-music.wav   $P-9x16-hookA-v2.mp4
mux out/v2/V2Main9x16HookB.mp4 audio/v2/main-b-music.wav   $P-9x16-hookB-v2.mp4
mux out/v2/V2Main9x16HookC.mp4 audio/v2/main-c-music.wav   $P-9x16-hookC-v2.mp4
mux out/v2/V2Teaser9x16.mp4    audio/v2/teaser-a-music.wav Manasites-Promo-Teaser-2026-12-06-9x16-v2.mp4
mux out/v2/V2Main16x9.mp4      audio/v2/main-voice.wav     $P-16x9-voice-only-v2.mp4
mux out/v2/V2Main9x16HookA.mp4 audio/v2/main-voice.wav     $P-9x16-voice-only-v2.mp4

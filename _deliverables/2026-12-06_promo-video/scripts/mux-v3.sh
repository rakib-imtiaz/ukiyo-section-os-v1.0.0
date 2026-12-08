#!/usr/bin/env bash
# Mux the v3 video tracks with their audio (Remotion's bundled ffmpeg), then delete out/v3.
# Inputs: out/v3/<Comp>.mp4 (scripts/render-v3.sh), audio/v3/*.wav (scripts/mix_v3.py)
set -euo pipefail
cd "$(dirname "$0")/.."
FF=node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe  # Remotion's bundled ffmpeg
mux () { # video audio output
  $FF -hide_banner -loglevel error -y -i "$1" -i "$2" -map 0:v:0 -map 1:a:0 -c:v copy \
      -c:a aac -b:a 256k -ar 48000 -ac 2 -shortest -movflags +faststart "$3"
  echo "wrote $3"
}
P=Manasites-Promo-2026-12-07
mux out/v3/V3Main16x9.mp4      audio/v3/main-b-music.wav   $P-16x9-v3.mp4
mux out/v3/V3Main9x16HookB.mp4 audio/v3/main-b-music.wav   $P-9x16-hookB-v3.mp4
mux out/v3/V3Teaser9x16.mp4    audio/v3/teaser-b-music.wav Manasites-Promo-Teaser-2026-12-07-9x16-v3.mp4
mux out/v3/V3Main16x9.mp4      audio/v3/main-voice.wav     $P-16x9-voice-only-v3.mp4
mux out/v3/V3Main9x16HookB.mp4 audio/v3/main-voice.wav     $P-9x16-voice-only-v3.mp4
if [ "${KEEP_OUT:-0}" != "1" ]; then rm -rf out/v3 && echo "deleted out/v3"; fi

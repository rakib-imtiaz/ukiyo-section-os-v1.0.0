#!/usr/bin/env bash
# Mux the rendered video tracks with the two audio mixes (Remotion's bundled ffmpeg), then measure.
# Inputs: out/<Comp>-video.mp4 (scripts/render-all.sh), audio/<cut>-music.wav, audio/<cut>-voice.wav (scripts/mix.py)
set -euo pipefail
cd "$(dirname "$0")/.."
FF=node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe  # Remotion's bundled ffmpeg
mux () { # video audio output
  $FF -hide_banner -loglevel error -y -i "$1" -i "$2" -map 0:v:0 -map 1:a:0 -c:v copy \
      -c:a aac -b:a 256k -ar 48000 -ac 2 -shortest -movflags +faststart "$3"
  echo "wrote $3"
}
mux out/Main16x9-video.mp4   audio/main-music.wav   Manasites-Promo-2026-12-06-16x9.mp4
mux out/Main9x16-video.mp4   audio/main-music.wav   Manasites-Promo-2026-12-06-9x16.mp4
mux out/Teaser9x16-video.mp4 audio/teaser-music.wav Manasites-Promo-Teaser-2026-12-06-9x16.mp4
mux out/Main16x9-video.mp4   audio/main-voice.wav   Manasites-Promo-2026-12-06-16x9-voice-only.mp4
mux out/Main9x16-video.mp4   audio/main-voice.wav   Manasites-Promo-2026-12-06-9x16-voice-only.mp4

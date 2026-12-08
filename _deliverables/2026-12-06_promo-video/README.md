# Manasites promo video (2026-12-06) — how to rebuild

## Files

| File | What |
|---|---|
| `Manasites-Promo-2026-12-06-16x9.mp4` | Main film, 1920×1080, voice + pad |
| `Manasites-Promo-2026-12-06-9x16.mp4` | Main film, 1080×1920 (recomposed, not cropped) |
| `Manasites-Promo-Teaser-2026-12-06-9x16.mp4` | 19 s teaser, 1080×1920 |
| `…-16x9-voice-only.mp4`, `…-9x16-voice-only.mp4` | Main film, voice only (no music bed) |
| `script.md` | Script, timings, captions, shot list, claim sources |

All five: H.264 (yuv420p), 30 fps, AAC 256 kb/s 48 kHz, about −14 LUFS integrated, true peak ≤ −1.5 dBTP.

### v2 — energetic cut (beat-cut, speed ramps, montage hooks)

| File | What |
|---|---|
| `Manasites-Promo-2026-12-06-16x9-v2.mp4` | Main film v2, 1920×1080, hook A, voice + beat |
| `Manasites-Promo-2026-12-06-9x16-hookA-v2.mp4` | Main film v2, 1080×1920, hook A (montage slam) |
| `Manasites-Promo-2026-12-06-9x16-hookB-v2.mp4` | Same, hook B (before/after snap) |
| `Manasites-Promo-2026-12-06-9x16-hookC-v2.mp4` | Same, hook C (85% → 91% → 94% counter) |
| `Manasites-Promo-Teaser-2026-12-06-9x16-v2.mp4` | 15 s teaser, 1080×1920, hook A |
| `…-16x9-voice-only-v2.mp4`, `…-9x16-voice-only-v2.mp4` | Main film v2, voice only (9:16 uses hook A) |
| `script-v2.md` | v2 script, hooks, timings, shot list |

Same format as v1. The three 9:16 hook files differ only in the first 3 s (picture and hook sounds).

### v3 — the new clean interface (2026-12-07)

| File | What |
|---|---|
| `Manasites-Promo-2026-12-07-16x9-v3.mp4` | Main film v3, 1920×1080, hook B, voice + beat |
| `Manasites-Promo-2026-12-07-9x16-hookB-v3.mp4` | Main film v3, 1080×1920, hook B, fills the frame |
| `Manasites-Promo-Teaser-2026-12-07-9x16-v3.mp4` | 15 s teaser, 1080×1920, hook B |
| `…-16x9-voice-only-v3.mp4`, `…-9x16-voice-only-v3.mp4` | Main film v3, voice only |
| `script-v3.md` | v3 script, shot list, sample data, claim sources |
| `qa-v3/` | 1-frame-per-second contact sheets of the three v3 films |

Same format as v1. v3 films the web app in its new look (white + onyx, lime point) with sample builds.

## Folders

- `src/` — the Remotion project (React). `Promo.tsx` (cuts and scene order), `Scenes.tsx` (shots), `kit.tsx` (camera, frames, cursor), `Captions.tsx`, `brand.tsx`.
- `src/data/` — `main.json`, `teaser.json` (line and word timings, written by `scripts/mix.py`), `assets.json` (image sizes).
- `public/cap/` — captures: `landing/` (landing page, headless Chrome over CDP, 1.5× and 2×), `app/` (local demo web app and panel lab, 2×; phone 3×), `crop/` (crops of app captures), `site/` (the landing's own Aurelune demo images).
- `public/fonts/` — Sora, Inter, DM Mono (local files from the repo; SIL Open Font License).
- `audio/` — `lines/*.wav` (one Kokoro WAV per line), `lines.json`, the four mixes.
- `scripts/` — capture, voice, mix, stills, render and mux scripts.
- `out/` — silent video renders from `render-all.sh` (intermediate; deleted after the mux, so run step 6 again before step 7).
- `stills/` — key frames from the finished films (thumbnails, posts). v2 stills start with `v2-`.
- v3 only: `src/v3/` (own entry point `index.ts` and `Root3.tsx`; `PromoV3.tsx` cuts and layers, `scenes3.tsx` shots and hook B, `kit3.tsx` cover camera, cards, phone, rings, `Captions3.tsx`; it reuses `src/v2/core.tsx`), `src/data/v3-*.json`, `public/cap/v3/` (web app captures, 2× desktop, 3× phone, with `rects.json`), `audio/v3/`, `scripts/*_v3.py`, `scripts/*-v3.*`.
- v2 only: `src/v2/` (`PromoV2.tsx` cuts and layers, `scenes.tsx` shots, `hooks.tsx` the three hooks, `core.tsx` speed ramps, whips, impacts, flashes, `CaptionsV2.tsx`), `src/data/v2-*.json`, `audio/v2/`, `scripts/*_v2.py`, `scripts/*-v2.sh`.

## Rebuild

Needs: Node 20+, Python 3.12 with `kokoro_onnx numpy scipy soundfile pillow`, and the Kokoro files in
`C:\Users\USER\.cache\kokoro-v1.0\` (`kokoro-v1.0.onnx`, `voices-v1.0.bin`).

1. **node_modules.** This folder's `node_modules` is a directory junction to `video/setup-guide/node_modules` (Remotion 4.0.494, no download). Recreate it with:
   `cmd /c mklink /J node_modules C:\patrick_workspace\SHOPIFY_APP\themebot-desktop\video\setup-guide\node_modules`.
   Remove it only with `cmd /c rmdir node_modules`: never delete through it.
   Renders use the Chrome Headless Shell that is already in that folder (see `remotion.config.ts`).
2. **Captures** (only if the product UI changed). Start the local demo (`npm run hosted:dev`, output to a log outside `.hosted-dev/`) and the landing (`npm run site:dev`). Then:
   - `node scripts/capture-landing.mjs` (hero and story sequences, compare stills)
   - `ONLY=map,app,phone,signin node scripts/capture-app.mjs` and `node scripts/capture-fix.mjs` (app screens; the cost meter, credits, e-mail, demo notes and local addresses are hidden in the capture browser; the wizard is thrown away before "Start building")
   - `python -I <script>` for crops and `assets.json` (see the crop step in `scripts/` notes) — then stop the servers.
   Nothing in the capture scripts starts a build or calls the AI engine.
3. **Voice:** `python -I scripts/make_voice.py` (all lines) or `… make_voice.py hook1 cta` (some). Edit the words in `scripts/voice_script.json`.
4. **Timeline and audio:** `python -I scripts/mix.py` → `src/data/*.json` and `audio/*-voice.wav`, `audio/*-music.wav`. The pad sits 20 LU under the voice and ducks a further 4 dB while the voice speaks.
5. **Check stills:** `node scripts/stills.mjs Main16x9,Main9x16,Teaser9x16 0.5` → review JPEGs in the job's tmp folder; `python -I scripts/sheet.py <dir> <out.jpg>` tiles them.
6. **Render:** `bash scripts/render-all.sh` (concurrency 2; about 10–20 min for all three).
7. **Mux:** `bash scripts/mux.sh` (Remotion's bundled ffmpeg, `node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe`).
8. **QA:** `bash scripts/qa.sh` → durations, loudness, and 1-frame-per-second contact sheets in the job's tmp folder.

Studio preview: `npx remotion studio`.

### Rebuild v2

Steps 1–2 are the same as v1. Then:

1. **Voice:** `python -I scripts/make_voice_v2.py` (lines in `scripts/voice_script_v2.json`, speed 1.12) → `audio/v2/lines/`. `… make_voice_v2.py --retime` re-times the words without new audio.
2. **Timeline, beat and mixes:** `python -I scripts/mix_v2.py` → `src/data/v2-main.json`, `v2-teaser.json`, `audio/v2/*.wav` (one music mix per hook, plus the voice-only track). About 25 s.
3. **Check stills:** `node scripts/stills.mjs V2Main16x9,V2Main9x16HookA 0.5 <times>` (times in seconds, comma-separated).
4. **Render:** `bash scripts/render-v2.sh` (concurrency 2; about 3 min per main film) → `out/v2/` (silent, intermediate; deleted after the mux, so render again before a new mux).
5. **Mux:** `bash scripts/mux-v2.sh`.
6. **QA:** `bash scripts/qa-v2.sh`.

### Rebuild v3

Step 1 is the same as v1. Then:

1. **Captures** (only if the web app UI changed). Start the local demo (`npm run hosted:dev`, log outside `.hosted-dev/` or the run log) and pass its log: `DEMO_LOG=<log> ONLY=home,cells,match,menu,new,panel,stores,phone,signin node scripts/capture-v3.mjs` → `public/cap/v3/`. Sign-in codes are rate-limited per e-mail; capture a few sections at a time. The sample builds live only in the capture browser. Then `python -I scripts/assets_v3.py` (image sizes → `src/data/v3-assets.json`, crop of the code window). `menu-closed.png` is a crop of `home-light.png` (x 240, y 1137, 2400 × 1044).
2. **Voice:** `python -I scripts/make_voice_v3.py` (lines in `scripts/voice_script_v3.json`; reuses the v2 audio when the words match) → `audio/v3/lines/`.
3. **Timeline, beat and mixes:** `python -I scripts/mix_v3.py` → `src/data/v3-main.json`, `v3-teaser.json`, `audio/v3/*.wav`.
4. **Check stills:** `node scripts/stills-v3.mjs <outDir> V3Main16x9,V3Main9x16HookB 0.4 [times]`, then `python -I scripts/sheet.py <dir> <out.jpg>`.
5. **Render:** `bash scripts/render-v3.sh` (entry `src/v3/index.ts`, concurrency 2) → `out/v3/` (silent, intermediate).
6. **Mux:** `bash scripts/mux-v3.sh` (deletes `out/v3` afterwards; `KEEP_OUT=1` keeps it).
7. **QA:** `bash scripts/qa-v3.sh` → durations, loudness, and contact sheets in `qa-v3/`.

Studio preview: `npx remotion studio src/v3/index.ts`.

## Licences and credits

- **Remotion** 4.0.494: free for individuals, for-profit organisations with up to 3 employees, non-profits and evaluation; a for-profit company with 4 or more employees needs a Company License (remotion.pro/license). See `node_modules/remotion/LICENSE.md`.
- **Kokoro-82M** voice model (Apache 2.0), run locally with `kokoro_onnx`.
- Fonts: Sora, Inter, DM Mono (SIL Open Font License 1.1).
- Music bed and whooshes: synthesized in `scripts/mix.py` (numpy). The v2 beat, risers and impacts: synthesized in `scripts/mix_v2.py` (numpy). No downloaded music or samples.
- Product screens show demo data (the Aurelune and Golden Crumb Bakery demo stores).

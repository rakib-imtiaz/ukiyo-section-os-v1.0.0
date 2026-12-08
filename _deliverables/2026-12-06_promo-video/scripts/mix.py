"""Timeline + audio mix for the Manasites promo.

Usage:  python -I scripts/mix.py

Reads audio/lines.json (from make_voice.py) and builds two cuts:
  main   (about 61 s, 16:9 and 9:16)     teaser (about 19 s, 9:16)
For each cut it writes:
  src/data/<cut>.json          line and word timings (seconds) for the composition
  audio/<cut>-voice.wav        voice only, 48 kHz stereo, normalised to -14 LUFS, true peak <= -1.5 dBTP
  audio/<cut>-music.wav        voice + a quiet synthesized pad (about 20 dB under the voice, ducked
                               under speech) + soft whooshes at scene changes; same loudness target
Loudness is measured here with an ITU-R BS.1770-4 meter (K-weighting, 400 ms blocks, gating).
Everything is synthesized locally with numpy; nothing is downloaded.
"""
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.ndimage import minimum_filter1d
from scipy.signal import lfilter, resample_poly, butter, sosfilt

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
SR = 48000
FPS = 30
TARGET_LUFS = -14.0
TP_CEIL_DB = -1.5

CUTS = {
    # (line id, silence before it in seconds); "tail" = hold after the last line
    "main": {
        "lead": 0.55,
        "lines": [("hook1", 0.0), ("hook2", 0.35), ("meet", 0.6), ("bring", 0.95), ("plan", 0.45), ("map", 0.4),
                  ("check", 0.5), ("fix", 0.35), ("theme", 0.55), ("draft", 0.5), ("mont1", 0.75), ("mont2", 0.3),
                  ("mont3", 0.3), ("cta", 1.45)],
        "tail": 2.9,
        "whoosh": ["meet", "bring", "plan", "check", "theme", "mont1", "cta"],
        "swell": ["meet", "cta"],
    },
    "teaser": {
        "lead": 0.45,
        "lines": [("hook1", 0.0), ("hook2", 0.3), ("meet", 0.5), ("teaser", 0.6), ("cta", 0.75)],
        "tail": 2.3,
        "whoosh": ["meet", "teaser", "cta"],
        "swell": ["meet", "cta"],
    },
}


# ---------------- loudness (BS.1770-4) ----------------
def k_weight(x):
    # pre-filter (high shelf) and RLB high-pass, coefficients for 48 kHz from the standard
    b1 = [1.53512485958697, -2.69169618940638, 1.19839281085285]
    a1 = [1.0, -1.69065929318241, 0.73248077421585]
    b2 = [1.0, -2.0, 1.0]
    a2 = [1.0, -1.99004745483398, 0.99007225036621]
    return lfilter(b2, a2, lfilter(b1, a1, x, axis=0), axis=0)


def lufs(x):
    if x.ndim == 1:
        x = x[:, None]
    y = k_weight(x)
    block, hop = int(0.4 * SR), int(0.1 * SR)
    powers = []
    for start in range(0, len(y) - block + 1, hop):
        seg = y[start:start + block]
        powers.append(np.sum(np.mean(seg ** 2, axis=0)))
    powers = np.array(powers)
    loud = -0.691 + 10 * np.log10(np.maximum(powers, 1e-12))
    g1 = powers[loud > -70]
    if not len(g1):
        return -70.0
    rel = -0.691 + 10 * np.log10(np.mean(g1)) - 10
    g2 = powers[(loud > -70) & (loud > rel)]
    return float(-0.691 + 10 * np.log10(np.mean(g2)))


def true_peak_db(x):
    up = resample_poly(x, 4, 1, axis=0)
    return float(20 * np.log10(np.max(np.abs(up)) + 1e-12))


def limit(x, ceiling_db=TP_CEIL_DB, release=0.08):
    """Look-ahead peak limiter on the 4x-oversampled envelope (gain only ever goes down, smoothly)."""
    ceiling = 10 ** (ceiling_db / 20)
    up = np.max(np.abs(resample_poly(x, 4, 1, axis=0)), axis=1)
    peak = up.reshape(-1, 4).max(axis=1)[: len(x)] if len(up) >= 4 * len(x) else np.pad(up, (0, 4 * len(x) - len(up))).reshape(-1, 4).max(axis=1)
    need = np.minimum(1.0, ceiling / np.maximum(peak, 1e-9))
    look = int(0.003 * SR)
    # look-ahead: take the minimum over the next `look` samples, then smooth the release
    ahead = minimum_filter1d(need, size=look, origin=-(look // 2), mode="nearest")
    g = np.empty_like(ahead)
    coef = np.exp(-1 / (release * SR))
    cur = 1.0
    for i, v in enumerate(ahead):
        cur = v if v < cur else v + (cur - v) * coef
        g[i] = cur
    return x * g[:, None]


# ---------------- synthesis ----------------
def pad_voices(n, rng, chord_hz, seed_offset=0):
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    for k, (f, amp) in enumerate(chord_hz):
        voice = np.zeros((n, 2))
        for d, pan in ((-0.12, 0.25), (0.0, 0.5), (0.13, 0.75)):
            ph = rng.uniform(0, 2 * np.pi)
            s = np.sin(2 * np.pi * (f + d) * t + ph) + 0.18 * np.sin(2 * np.pi * 2 * (f + d) * t + ph)
            voice[:, 0] += s * np.cos(pan * np.pi / 2)
            voice[:, 1] += s * np.sin(pan * np.pi / 2)
        lfo = 0.72 + 0.28 * np.sin(2 * np.pi * (0.045 + 0.017 * ((k + seed_offset) % 5)) * t + rng.uniform(0, 6.28))
        out += voice * (amp * lfo)[:, None]
    # warm it: gentle low-pass
    sos = butter(2, 2600, "low", fs=SR, output="sos")
    return sosfilt(sos, out, axis=0)


def air(n, rng):
    noise = rng.standard_normal((n, 2))
    sos = butter(2, [2500, 7000], "bandpass", fs=SR, output="sos")
    return sosfilt(sos, noise, axis=0) * 0.06


def whoosh(rng, dur=0.75):
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    # sweep a band-pass through a few steps (cheap and smooth enough when cross-faded)
    centers = 500 + 2600 * np.sin(np.pi * t) ** 1.5
    steps = 24
    for i in range(steps):
        a, b = i * n // steps, (i + 1) * n // steps
        c = centers[(a + b) // 2]
        sos = butter(2, [c * 0.6, min(c * 1.6, SR / 2 - 100)], "bandpass", fs=SR, output="sos")
        seg = sosfilt(sos, noise[max(0, a - 400):b])[-(b - a):]
        out[a:b] = seg
    env = np.sin(np.pi * t) ** 2.2
    mono = out * env
    pan = np.linspace(0.35, 0.65, n)
    return np.stack([mono * np.cos(pan * np.pi / 2), mono * np.sin(pan * np.pi / 2)], axis=1)


def thump(dur=0.6):
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * 52 * t) * np.exp(-t * 7)
    return np.stack([s, s], axis=1)


def smooth_env(points, n):
    """Piecewise envelope from (time, value) points with cosine ramps between them."""
    env = np.ones(n)
    pts = sorted(points)
    for (t0, v0), (t1, v1) in zip(pts, pts[1:]):
        a, b = int(t0 * SR), min(n, int(t1 * SR))
        if b <= a:
            continue
        x = np.linspace(0, 1, b - a)
        env[a:b] = v0 + (v1 - v0) * (0.5 - 0.5 * np.cos(np.pi * x))
    env[int(pts[-1][0] * SR):] = pts[-1][1]
    env[: int(pts[0][0] * SR)] = pts[0][1]
    return env


# ---------------- build ----------------
def build(cut_name, cut, lines):
    rng = np.random.default_rng(7 if cut_name == "main" else 11)
    t = cut["lead"]
    placed = []
    for lid, gap in cut["lines"]:
        t += gap
        line = lines[lid]
        x, sr = sf.read(ROOT / line["file"], dtype="float32")
        x48 = resample_poly(x, 2, 1).astype(np.float64)
        dur = len(x48) / SR
        placed.append({"id": lid, "text": line["text"], "start": round(t, 3), "end": round(t + dur, 3), "audio": x48,
                       "words": [{"w": w["w"], "start": round(t + w["start"], 3), "end": round(t + w["end"], 3)} for w in line["words"]]})
        t += dur
    total = t + cut["tail"]
    frames = int(np.ceil(total * FPS))
    n = int(frames / FPS * SR)

    voice = np.zeros((n, 2))
    speech_mask = np.zeros(n)
    for p in placed:
        a = int(p["start"] * SR)
        b = min(n, a + len(p["audio"]))
        voice[a:b, 0] += p["audio"][: b - a]
        voice[a:b, 1] += p["audio"][: b - a]
        speech_mask[max(0, a - int(0.12 * SR)):min(n, b + int(0.2 * SR))] = 1.0

    # voice only: normalise, limit, normalise again (the limiter only touches rare plosive peaks)
    v_gain = 10 ** ((TARGET_LUFS - lufs(voice)) / 20)
    voice_out = limit(voice * v_gain)
    voice_out *= 10 ** ((TARGET_LUFS - lufs(voice_out)) / 20)
    voice_out = limit(voice_out)
    voice_lufs = lufs(voice_out)

    # pad bed: one chord, a second voicing for the second half, swells at the logo and the CTA
    chord_a = [(73.42, 0.55), (110.0, 0.5), (146.83, 0.45), (185.0, 0.32), (220.0, 0.3), (329.63, 0.22), (554.37, 0.1)]  # D maj9
    chord_b = [(73.42, 0.5), (98.0, 0.45), (146.83, 0.42), (196.0, 0.3), (246.94, 0.28), (369.99, 0.2), (587.33, 0.09)]  # G/D maj7
    pa = pad_voices(n, rng, chord_a)
    pb = pad_voices(n, rng, chord_b, seed_offset=2)
    by_id = {p["id"]: p for p in placed}
    switch = by_id.get("mont1", by_id.get("teaser"))["start"] - 0.4
    xf = smooth_env([(0, 1.0), (switch - 1.2, 1.0), (switch + 1.2, 0.0)], n)
    pad = pa * xf[:, None] + pb * (1 - xf)[:, None] + air(n, rng)
    # fade in, fade out
    pad *= smooth_env([(0, 0.0), (2.2, 1.0), (total - 2.6, 1.0), (total - 0.05, 0.0)], n)[:, None]
    # swells
    sw = np.ones(n)
    for lid in cut["swell"]:
        if lid in by_id:
            s0 = by_id[lid]["start"]
            sw *= smooth_env([(0, 1.0), (s0 - 0.8, 1.0), (s0 + 0.2, 1.45), (s0 + 2.2, 1.0)], n)
    pad *= sw[:, None]
    # ducking under speech (smoothed mask), extra -4 dB while the voice talks
    k = int(0.18 * SR)
    duck_mask = np.convolve(speech_mask, np.ones(k) / k, mode="same")
    pad *= (1 - duck_mask * (1 - 10 ** (-4 / 20)))[:, None]
    # level: about 20 dB under the voice (integrated loudness of the bed vs the voice)
    pad *= 10 ** ((voice_lufs - 20 - lufs(pad)) / 20)

    fx = np.zeros((n, 2))
    for lid in cut["whoosh"]:
        if lid not in by_id:
            continue
        w = whoosh(rng)
        at = int((by_id[lid]["start"] - 0.62) * SR)
        a, b = max(0, at), min(n, at + len(w))
        fx[a:b] += w[: b - a]
    th = thump()
    if "meet" in by_id:
        at = int((by_id["meet"]["start"] - 0.05) * SR)
        fx[at:at + len(th)] += th[: max(0, min(len(th), n - at))] * 0.6
    fx *= 10 ** ((voice_lufs - 24 - lufs(fx)) / 20) if np.any(fx) else 0

    music = voice_out + pad + fx
    music *= 10 ** ((TARGET_LUFS - lufs(music)) / 20)
    music = limit(music)
    music *= 10 ** ((TARGET_LUFS - lufs(music)) / 20)
    music = limit(music)

    (ROOT / "audio").mkdir(exist_ok=True)
    sf.write(ROOT / "audio" / f"{cut_name}-voice.wav", voice_out.astype(np.float32), SR, subtype="PCM_24")
    sf.write(ROOT / "audio" / f"{cut_name}-music.wav", music.astype(np.float32), SR, subtype="PCM_24")

    data = {
        "cut": cut_name, "fps": FPS, "durationInFrames": frames, "duration": round(frames / FPS, 3),
        "lines": [{k2: v for k2, v in p.items() if k2 != "audio"} for p in placed],
    }
    out = ROOT / "src" / "data"
    out.mkdir(parents=True, exist_ok=True)
    (out / f"{cut_name}.json").write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")

    pad_rel = lufs(pad) - voice_lufs
    print(f"[{cut_name}] {frames} frames = {frames / FPS:.2f} s | voice {lufs(voice_out):.2f} LUFS, TP {true_peak_db(voice_out):.2f} dBTP"
          f" | music mix {lufs(music):.2f} LUFS, TP {true_peak_db(music):.2f} dBTP | pad {pad_rel:.1f} LU vs voice")
    for p in placed:
        print(f"   {p['id']:7s} {p['start']:6.2f} -> {p['end']:6.2f}")


def main():
    lines = json.loads((ROOT / "audio" / "lines.json").read_text(encoding="utf-8"))
    for name, cut in CUTS.items():
        build(name, cut, lines)


if __name__ == "__main__":
    main()

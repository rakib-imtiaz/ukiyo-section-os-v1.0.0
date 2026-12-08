"""v3 timeline + beat-driven music for the Manasites promo (the clean-look film, 2026-12-07).

A copy of scripts/mix_v2.py with the v3 scene list: hook B only, the new "Building now" page cells,
the match row (85 -> 91 -> 94 %, "Goal met"), the new Builds home line. Same beat, same mix rules.

Usage:  python -I scripts/mix_v3.py

Reads audio/v3/lines.json (scripts/make_voice_v3.py). Everything sits on one beat grid: 120 BPM, so one
beat = 0.5 s = 15 frames at 30 fps. Every voice line starts on a beat; every scene cut, slam, hit, flash
and speed-ramp turning point is a beat (or an 8th note in the hook).

Cuts written:
  main   (about 51 s; 16:9 and 9:16)   hook B
  teaser (15 s, 9:16, hook B)
For each cut:
  src/data/v3-<cut>.json             lines, word timings, scenes, hits, flashes, marks (seconds)
  audio/v3/<cut>-voice.wav           voice only, 48 kHz stereo, -14 LUFS, true peak <= -2.0 dBTP (about -1.5 after AAC)
  audio/v3/<cut>-<hook>-music.wav    voice + synthesized beat + FX, same loudness target
The beat (kick + sub, hats, claps on 2 and 4, bass, chord stabs, risers, reverse swells, booms) is
synthesized here with numpy. Nothing is downloaded. The music ducks under the voice: about 10 LU under
it while it speaks, louder in the gaps.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import butter, resample_poly, sosfilt

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import mix as v1  # noqa: E402  (BS.1770 meter, limiter, whoosh)

sys.stdout.reconfigure(encoding="utf-8")
ROOT = HERE.parent
SR = 48000
FPS = 30
BPM = 120
B = 60 / BPM  # one beat in seconds
TARGET_LUFS = -14.0
# limiter ceiling: -2.0 dBTP in the WAV leaves room for the AAC encode (it adds a few tenths of a dB)
CEIL_DB = -2.0
UNDER_VOICE_LU = 10.0  # music under the voice while it speaks
DUCK_DB = 8.0          # extra music level in the gaps


def nb(t):
    """Next beat at or after t."""
    return math.ceil(round(t / B, 6)) * B


def rb(t):
    """Nearest beat."""
    return round(t / B) * B


# ---------------- timeline ----------------
def place(lines, seq):
    out, t = {}, 0.0
    for lid, gap, at_least in seq:
        s = nb(t + gap)
        if at_least is not None:
            s = max(s, at_least(out))
        words = lines[lid]["words"]
        out[lid] = {"id": lid, "text": lines[lid]["text"], "start": round(s, 3), "end": round(s + lines[lid]["dur"], 3),
                    "file": lines[lid]["file"],
                    "words": [{"w": w["w"], "start": round(s + w["start"], 3), "end": round(s + w["end"], 3)} for w in words]}
        t = out[lid]["end"]
    return out


def word_at(line, word, n=0):
    norm = lambda w: "".join(ch for ch in w.lower() if ch.isalnum() or ch == "'")
    hits = [w for w in line["words"] if norm(w["w"]) == norm(word)]
    return (hits[n] if len(hits) > n else line["words"][0])["start"]


HOOK = 6 * B  # 3.0 s, the same for every variant

HOOK_HITS = {
    # (time, kind): "big" boom + crack, "mid" hit, "tick" a short click on montage cuts
    "a": [(0.0, "big")] + [(i * B / 2, "tick") for i in range(1, 12) if i not in (4, 8)] + [(2 * B, "mid"), (4 * B, "mid")],
    "b": [(0.0, "mid"), (3 * B, "big")],
    "c": [(0.0, "mid"), (1.5 * B, "mid"), (3 * B, "mid"), (4.5 * B, "big")],
}
HOOK_FLASH = {"a": [2 * B, 4 * B], "b": [3 * B], "c": [1.5 * B, 3 * B, 4.5 * B]}
HOOK_WHOOSH = {"a": [], "b": [3 * B - 0.18], "c": []}


def main_timeline(lines):
    L = place(lines, [
        ("open", 0.0, lambda o: HOOK),
        ("need", 0.12, None),
        ("meet", 0.2, None),
        ("bring", 0.2, lambda o: o["meet"]["start"] + 4 * B),
        ("plan", 0.15, None),
        ("build", 0.15, None),
        ("check", 0.15, lambda o: o["build"]["start"] + 5 * B),
        ("fix", 0.15, None),
        ("theme", 0.05, lambda o: nb(o["fix"]["end"] + 0.05) + 2 * B),
        ("draft", 0.2, None),
        ("m1", 0.15, None),
        ("home", 0.12, None),
        ("m3", 0.12, None),
        ("m4", 0.12, None),
        ("m5", 0.12, None),
        ("m6", 0.12, None),
        ("cta", 0.1, lambda o: nb(o["m6"]["end"] + 0.1) + 4 * B),
    ])
    g = lambda k: L[k]["start"]
    drop = g("meet")
    target = nb(L["fix"]["end"] + 0.05)
    draft_land = rb(word_at(L["draft"], "draft") - 0.05)
    wall = nb(L["m6"]["end"] + 0.1)
    web_phone = rb(word_at(L["m6"], "your") - 0.1)
    phone_desk = rb(word_at(L["m6"], "or") - 0.05)
    url = word_at(L["cta"], "Manasites")
    end = nb(L["cta"]["end"] + 1.6)
    marks = {"hookEnd": HOOK, "drop": drop, "nameAt": word_at(L["meet"], "Manasites."), "ffStart": g("build"), "ffEnd": g("check"),
             "target": target, "draftLand": draft_land, "wall": wall, "cta": g("cta"), "url": url, "end": end,
             "storeAt": rb(word_at(L["m1"], "build")), "pasteAt": word_at(L["bring"], "Paste"), "filesAt": word_at(L["bring"], "Add"),
             "sectionsAt": rb(word_at(L["plan"], "and")), "diffAt": rb(word_at(L["check"], "against")), "r2At": rb(word_at(L["fix"], "fixed,")),
             "r3At": rb(word_at(L["fix"], "after")), "nativeAt": rb(word_at(L["theme"], "Native")), "noCodeAt": rb(word_at(L["theme"], "No")),
             "liveAt": rb(word_at(L["draft"], "live")), "pauseAt": rb(word_at(L["m5"], "Pause")),
             "pageByPage": rb(word_at(L["build"], "page")), "needsAt": rb(word_at(L["home"], "needs"))}
    scenes = [
        ("open", HOOK, g("need"), "flash"),
        ("need", g("need"), drop, "whipL"),
        ("logo", drop, g("bring"), "flash"),
        ("bring", g("bring"), g("plan"), "whipL"),
        ("plan", g("plan"), g("build"), "whipU"),
        ("cells", g("build"), g("check"), "whipL"),
        ("match", g("check"), g("fix"), "punch"),
        ("rounds", g("fix"), g("theme"), "punch"),
        ("theme", g("theme"), g("draft"), "whipL"),
        ("draft", g("draft"), g("m1"), "whipU"),
        ("delivery", g("m1"), g("home"), "whipL"),
        ("home", g("home"), g("m3"), "whipU"),
        ("compare", g("m3"), g("m4"), "whipR"),
        ("code", g("m4"), g("m5"), "whipL"),
        ("menu", g("m5"), g("m6"), "punch"),
        ("web", g("m6"), web_phone, "whipL"),
        ("phone", web_phone, phone_desk, "whipU"),
        ("desktop", phone_desk, wall, "whipL"),
        ("wall", wall, g("cta"), "punch"),
        ("end", g("cta"), end, "flash"),
    ]
    sections = [
        (0.0, HOOK, "full"),
        (HOOK, drop - B, "break"),
        (drop - B, drop, "gap"),
        (drop, g("build"), "full"),
        (g("build"), g("check"), "ff"),
        (g("check"), target - B, "full"),
        (target - B, target, "gap"),
        (target, g("theme"), "slow"),
        (g("theme"), draft_land, "full"),
        (draft_land, draft_land + 2 * B, "half"),
        (draft_land + 2 * B, wall, "full"),
        (wall, g("cta") - B, "roll"),
        (g("cta") - B, g("cta"), "gap"),
        (g("cta"), rb(url), "full"),
        (rb(url), end, "outro"),
    ]
    body_hits = [(drop, "big"), (target, "big"), (draft_land, "mid"), (g("cta"), "big"), (rb(url), "mid")]
    body_flash = [drop, target, g("cta")]
    risers = [(g("need"), drop), (g("fix"), target), (wall, g("cta"))]
    swells = [drop, target, g("cta"), g("theme")]
    falls = [target]
    return {"lines": [L[k] for k in L], "marks": marks, "scenes": scenes, "sections": sections, "end": end,
            "hits": body_hits, "flash": body_flash, "risers": risers, "swells": swells, "falls": falls}


def teaser_timeline(lines):
    L = place(lines, [
        ("meet", 0.0, lambda o: HOOK),
        ("teaser", 0.2, lambda o: o["meet"]["start"] + 3 * B),
        ("cta", 0.05, lambda o: nb(o["teaser"]["end"] + 0.05) + 2 * B),
    ])
    g = lambda k: L[k]["start"]
    drop = g("meet")
    target = nb(L["teaser"]["end"] + 0.05)
    url = word_at(L["cta"], "Manasites")
    end = max(15.0, nb(L["cta"]["end"] + 1.4))
    t0 = g("teaser")
    marks = {"hookEnd": HOOK, "drop": drop, "nameAt": word_at(L["meet"], "Manasites."), "target": target, "cta": g("cta"), "url": url, "end": end,
             "editAt": rb(word_at(L["teaser"], "editable")), "checkAt": rb(word_at(L["teaser"], "checked"))}
    scenes = [
        ("logo", drop, t0, "flash"),
        ("tflow", t0, target - B, "whipL"),
        ("target", target - B, g("cta"), "cut"),
        ("end", g("cta"), end, "flash"),
    ]
    sections = [
        (0.0, drop, "full"),
        (drop, target - B, "full"),
        (target - B, target, "gap"),
        (target, g("cta"), "slow"),
        (g("cta"), rb(url), "full"),
        (rb(url), end, "outro"),
    ]
    return {"lines": [L[k] for k in L], "marks": marks, "scenes": scenes, "sections": sections, "end": end,
            "hits": [(drop, "big"), (target, "big"), (g("cta"), "big"), (rb(url), "mid")], "flash": [drop, target, g("cta")],
            "risers": [(t0 + 2 * B, target)], "swells": [drop, target, g("cta")], "falls": [target]}


# ---------------- instruments ----------------
def lp(x, f, order=2):
    return sosfilt(butter(order, f, "low", fs=SR, output="sos"), x, axis=0)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, "high", fs=SR, output="sos"), x, axis=0)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, min(hi, SR / 2 - 200)], "bandpass", fs=SR, output="sos"), x, axis=0)


def stereo(m, width=0.0, rng=None):
    if width and rng is not None:
        d = int(0.00035 * SR)
        r = np.concatenate([np.zeros(d), m[:-d]]) if d else m
        return np.stack([m, (1 - width) * m + width * r], axis=1)
    return np.stack([m, m], axis=1)


def kick():
    n = int(0.55 * SR)
    t = np.arange(n) / SR
    f = 47 + 125 * np.exp(-t * 32)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5.2)
    click = hp(np.random.default_rng(1).standard_normal(n), 2500) * np.exp(-t * 700) * 0.6
    x = np.tanh(1.8 * (body + click))
    x[: int(0.002 * SR)] *= np.linspace(0, 1, int(0.002 * SR))
    return stereo(x)


def clap(rng):
    n = int(0.42 * SR)
    t = np.arange(n) / SR
    noise = bp(rng.standard_normal(n), 900, 3200)
    env = np.zeros(n)
    for k, d in enumerate((0.0, 0.011, 0.022)):
        a = int(d * SR)
        env[a:] += np.exp(-(t[a:] - d) * 140) * (0.8 if k < 2 else 1.0)
    env += 0.35 * np.exp(-np.maximum(t - 0.03, 0) * 16) * (t > 0.03)
    m = noise * env
    return np.stack([m, np.roll(m, int(0.0006 * SR))], axis=1)


def hat(rng, open_=False):
    n = int((0.22 if open_ else 0.06) * SR)
    t = np.arange(n) / SR
    m = hp(rng.standard_normal(n), 7200, 4) * np.exp(-t * (14 if open_ else 95))
    pan = rng.uniform(0.35, 0.65)
    return np.stack([m * np.cos(pan * np.pi / 2), m * np.sin(pan * np.pi / 2)], axis=1) * 1.4


def tone(freq, dur, harm=(1.0, 0.5, 0.33, 0.25, 0.2, 0.16, 0.13, 0.11), detune=0.0, rng=None):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    ph = rng.uniform(0, 2 * np.pi) if rng is not None else 0.0
    for k, a in enumerate(harm, start=1):
        if freq * k > 9000:
            break
        x += a * np.sin(2 * np.pi * freq * (1 + detune) * k * t + ph * k)
    return x


def bass_note(freq, dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * 2 * freq * t) + 0.12 * np.sin(2 * np.pi * 3 * freq * t)
    env = np.minimum(1, t / 0.004) * np.exp(-t * 3.0)
    env[-int(0.02 * SR):] *= np.linspace(1, 0, int(0.02 * SR))
    return stereo(np.tanh(1.5 * x * env))


def stab(freqs, dur, rng):
    m = sum(tone(f, dur, detune=d, rng=rng) for f in freqs for d in (-0.004, 0.004))
    n = len(m)
    t = np.arange(n) / SR
    m = lp(m, 2400) * np.minimum(1, t / 0.003) * np.exp(-t * 9)
    return np.stack([m, np.roll(m, int(0.004 * SR))], axis=1)


def boom(rng, dur=1.6):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 30 + 60 * np.exp(-t * 9)
    low = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.4)
    crack = bp(rng.standard_normal(n), 1800, 7000) * np.exp(-t * 38) * 0.55
    body = lp(rng.standard_normal(n), 400) * np.exp(-t * 6) * 0.5
    tail = bp(rng.standard_normal(n), 300, 2400) * np.exp(-t * 2.2) * 0.12
    m = np.tanh(1.6 * low) + crack + body
    return np.stack([m + tail, m + np.roll(tail, 900)], axis=1)


def hit(rng):
    n = int(0.7 * SR)
    t = np.arange(n) / SR
    f = 45 + 90 * np.exp(-t * 20)
    low = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6)
    crack = bp(rng.standard_normal(n), 2000, 8000) * np.exp(-t * 60) * 0.5
    return stereo(np.tanh(1.4 * low) + crack)


def tick(rng):
    n = int(0.05 * SR)
    t = np.arange(n) / SR
    return stereo(bp(rng.standard_normal(n), 2500, 7000) * np.exp(-t * 120) * 0.7)


def riser(rng, dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    p = t / dur
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    steps = 40
    for i in range(steps):
        a, b = i * n // steps, (i + 1) * n // steps
        c = 300 * (40 ** ((a + b) / 2 / n))
        out[a:b] = bp(noise[max(0, a - 600):b], c * 0.7, c * 1.4)[-(b - a):]
    sweep = np.sin(2 * np.pi * np.cumsum(180 * 6 ** p) / SR) * 0.25
    env = p ** 2.2
    m = (out + sweep) * env
    return np.stack([m, np.roll(m, int(0.003 * SR))], axis=1)


def swell(rng, dur=B):
    n = int(dur * SR)
    t = np.arange(n) / SR
    m = bp(rng.standard_normal(n), 400, 6000) * np.exp(-t * 7)
    m = m[::-1]
    return np.stack([m, np.roll(m, int(0.002 * SR))], axis=1)


def fall(rng, dur=1.1):
    """Down-lifter: the pitch drops into the slow motion."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 40 + 260 * np.exp(-t * 3.2)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.8)
    nz = lp(rng.standard_normal(n), 1200) * np.exp(-t * 3) * 0.3
    return stereo(s * 0.8 + nz)


def add(buf, x, t, gain=1.0):
    a = int(round(t * SR))
    if a >= len(buf):
        return
    if a < 0:
        x, a = x[-a:], 0
    b = min(len(buf), a + len(x))
    buf[a:b] += x[: b - a] * gain


# D minor: Dm - Bb - F - C, one chord per bar (4 beats = 2 s) from t = 0.
CHORDS = [(73.42, (293.66, 349.23, 440.0)), (58.27, (293.66, 349.23, 466.16)), (87.31, (349.23, 440.0, 523.25)), (65.41, (329.63, 392.0, 523.25))]


def music_bed(tl, n, rng, hook):
    drums = np.zeros((n, 2))
    bass = np.zeros((n, 2))
    keys = np.zeros((n, 2))
    fx = np.zeros((n, 2))
    k = kick()
    claps = [clap(rng) for _ in range(4)]
    hats = [hat(rng) for _ in range(8)]
    ohat = hat(rng, open_=True)
    kicks = []
    profile_at = lambda t: next((p for a, b, p in tl["sections"] if a - 1e-6 <= t < b - 1e-6), "outro")
    nbeats = int(tl["end"] / B) + 1
    for i in range(nbeats):
        t = i * B
        prof = profile_at(t)
        pos = i % 4
        root, chord = CHORDS[(i // 4) % 4]
        if prof in ("full", "ff", "roll"):
            add(drums, k, t, 1.0)
            kicks.append(t)
            if pos in (1, 3):
                add(drums, claps[i % 4], t, 1.6)
            add(drums, hats[i % 8], t + B / 2, 0.75)
            add(bass, bass_note(root, B / 2 - 0.01), t + B / 2, 0.55)
            if pos in (1, 3):
                add(keys, stab(chord, 0.3, rng), t + B / 2, 0.16)
            if prof == "ff":
                for q in (1, 3):
                    add(drums, hats[(i + q) % 8], t + q * B / 4, 0.5)
                add(drums, ohat, t + B / 2, 0.3)
            elif prof == "full":
                for q in (1, 3):
                    add(drums, hats[(i + q) % 8], t + q * B / 4, 0.25)
            if prof == "roll":
                for q in range(1, 4):
                    add(drums, claps[(i + q) % 4], t + q * B / 4, 0.35 + 0.15 * q)
        elif prof == "half":
            if pos in (0, 2):
                add(drums, k, t, 0.9)
                kicks.append(t)
            if pos == 2:
                add(drums, claps[0], t, 1.4)
            add(drums, hats[i % 8], t + B / 2, 0.45)
            add(bass, bass_note(root, B - 0.02), t, 0.5)
        elif prof == "break":
            add(drums, hats[i % 8], t + B / 2, 0.4)
            if pos == 0:
                add(keys, stab(chord, 1.2, rng), t, 0.12)
        elif prof == "outro":
            if pos == 0 or i == int(round(tl["marks"]["url"] / B)):
                add(keys, stab(chord, 1.8, rng), t, 0.11)
    # pad: a soft sustained chord under everything except the gaps, filtered darker in the break
    pad = np.zeros((n, 2))
    for bar in range(int(tl["end"] / (4 * B)) + 1):
        root, chord = CHORDS[bar % 4]
        m = sum(tone(f / 2, 4 * B + 0.1, harm=(1, 0.3, 0.12), detune=d, rng=rng) for f in chord for d in (-0.003, 0.003))
        tt = np.arange(len(m)) / SR
        m *= np.minimum(1, tt / 0.08) * np.minimum(1, (tt[::-1]) / 0.08)
        add(pad, np.stack([m, np.roll(m, 300)], axis=1), bar * 4 * B, 0.05)
    pad = lp(pad, 1800)
    gaps = [(a, b) for a, b, p in tl["sections"] if p in ("gap",)]
    gate = np.ones(n)
    for a, b in gaps:
        gate[int(a * SR):int(b * SR)] = 0.0
    gate = uniform_filter1d(gate, 480)
    # sidechain pump from the kicks (bass, keys and pad duck after each kick)
    sc = np.ones(n)
    shape = 1 - 0.65 * np.exp(-np.arange(int(0.25 * SR)) / SR / 0.07)
    for t in kicks:
        a = int(t * SR)
        b = min(n, a + len(shape))
        sc[a:b] = np.minimum(sc[a:b], shape[: b - a])
    tonal = (bass + keys + pad) * sc[:, None]
    bed = (drums + tonal) * gate[:, None]
    # FX on the grid
    for a, b in tl["risers"]:
        add(fx, riser(rng, b - a), a, 0.35)
    for t in tl["swells"]:
        add(fx, swell(rng), t - B, 0.5)
    for t in tl["falls"]:
        add(fx, fall(rng), t, 0.6)
    hits = list(tl["hits"]) + (HOOK_HITS[hook] if hook else [])
    for t, kind in hits:
        if kind == "big":
            add(fx, boom(rng), t, 0.9)
        elif kind == "mid":
            add(fx, hit(rng), t, 0.75)
        else:
            add(fx, tick(rng), t, 0.5)
    whooshes = [s[1] - 0.16 for s in tl["scenes"] if s[3].startswith("whip")] + (HOOK_WHOOSH[hook] if hook else [])
    for t in whooshes:
        add(fx, v1.whoosh(rng, 0.34), t - 0.01, 0.6)
    # the outro fades to silence
    fade = v1.smooth_env([(0, 1.0), (tl["end"] - 1.2, 1.0), (tl["end"] - 0.02, 0.0)], n)
    return (bed + fx) * fade[:, None], drums


def build(cut, tl, lines_meta, hooks):
    end = tl["end"]
    frames = int(round(end * FPS))
    n = int(frames / FPS * SR)
    voice = np.zeros((n, 2))
    speech = np.zeros(n)
    for ln in tl["lines"]:
        x, sr = sf.read(ROOT / ln["file"], dtype="float32")
        x48 = resample_poly(x, 2, 1).astype(np.float64)
        a = int(ln["start"] * SR)
        b = min(n, a + len(x48))
        voice[a:b, 0] += x48[: b - a]
        voice[a:b, 1] += x48[: b - a]
        speech[max(0, a - int(0.06 * SR)):min(n, b + int(0.15 * SR))] = 1.0
    voice = hp(voice, 90)
    v_gain = 10 ** ((TARGET_LUFS - v1.lufs(voice)) / 20)
    voice_out = v1.limit(voice * v_gain, CEIL_DB)
    voice_out *= 10 ** ((TARGET_LUFS - v1.lufs(voice_out)) / 20)
    voice_out = v1.limit(voice_out, CEIL_DB)
    vl = v1.lufs(voice_out)
    out_dir = ROOT / "audio" / "v3"
    out_dir.mkdir(parents=True, exist_ok=True)
    sf.write(out_dir / f"{cut}-voice.wav", voice_out.astype(np.float32), SR, subtype="PCM_24")
    # ducking: smooth speech mask (fast attack, slower release)
    k = int(0.09 * SR)
    duck = uniform_filter1d(speech, k)
    duck_gain = 10 ** (-DUCK_DB * np.clip(duck, 0, 1) / 20)
    sp = speech > 0.5
    report = {}
    for hook in hooks:
        rng = np.random.default_rng(21)
        bed, drums = music_bed(tl, n, rng, hook)
        bed = bed * duck_gain[:, None]
        # level the bed: its loudness while the voice speaks sits UNDER_VOICE_LU below the voice
        bed_speech = v1.lufs(bed[sp]) if sp.any() else v1.lufs(bed)
        v_speech = v1.lufs(voice_out[sp])
        bed *= 10 ** ((v_speech - UNDER_VOICE_LU - bed_speech) / 20)
        mix = voice_out + bed
        mix *= 10 ** ((TARGET_LUFS - v1.lufs(mix)) / 20)
        mix = v1.limit(mix, CEIL_DB)
        mix *= 10 ** ((TARGET_LUFS - v1.lufs(mix)) / 20)
        mix = v1.limit(mix, CEIL_DB)
        name = f"{cut}-{hook}-music.wav" if hook else f"{cut}-music.wav"
        sf.write(out_dir / name, mix.astype(np.float32), SR, subtype="PCM_24")
        gaps = maximum_filter1d(speech, int(0.6 * SR)) < 0.5
        report[hook or "-"] = {
            "mix": round(v1.lufs(mix), 2), "tp": round(v1.true_peak_db(mix), 2),
            "bedUnderVoice": round(v_speech - v1.lufs(bed[sp]), 1),
            "bedGapsVsVoice": round(v1.lufs(bed[gaps]) - v_speech, 1) if gaps.sum() > SR else None,
        }
        if hook in ("b", None):
            drum_check(drums)
    data = {
        "cut": cut, "fps": FPS, "bpm": BPM, "durationInFrames": frames, "duration": round(frames / FPS, 3),
        "lines": [{kk: v for kk, v in ln.items() if kk != "file"} for ln in tl["lines"]],
        "marks": {k2: round(v, 3) for k2, v in tl["marks"].items()},
        "scenes": [{"id": s, "from": round(a, 3), "to": round(b, 3), "fx": fx} for s, a, b, fx in tl["scenes"]],
        "hits": [{"t": round(t, 3), "k": kk} for t, kk in tl["hits"]],
        "flash": [round(t, 3) for t in tl["flash"]],
        "sections": [[round(x, 3), round(y, 3), pr] for x, y, pr in tl["sections"]],
        "hookHits": {h: [{"t": round(t, 3), "k": kk} for t, kk in HOOK_HITS[h]] for h in "b"},
        "hookFlash": {h: HOOK_FLASH[h] for h in "b"},
    }
    (ROOT / "src" / "data" / f"v3-{cut}.json").write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"[{cut}] {frames} frames = {frames / FPS:.2f} s | voice {vl:.2f} LUFS TP {v1.true_peak_db(voice_out):.2f} | {report}")
    for ln in tl["lines"]:
        print(f"   {ln['id']:7s} {ln['start']:6.2f} -> {ln['end']:6.2f}  (beat {ln['start'] / B:.0f})")
    print("   marks", {k2: round(v, 2) for k2, v in tl["marks"].items()})


def drum_check(drums):
    """Numbers for the drum bus: is it thin? (band energy, crest factor)."""
    m = drums.mean(axis=1)
    if not np.any(m):
        return
    spec = np.abs(np.fft.rfft(m * np.hanning(len(m)))) ** 2
    f = np.fft.rfftfreq(len(m), 1 / SR)
    tot = spec.sum()
    bands = [(20, 60), (60, 120), (120, 400), (400, 2000), (2000, 6000), (6000, 16000)]
    share = {f"{a}-{b}": round(100 * spec[(f >= a) & (f < b)].sum() / tot, 1) for a, b in bands}
    rms = np.sqrt(np.mean(m ** 2))
    crest = 20 * np.log10(np.max(np.abs(m)) / max(rms, 1e-9))
    print(f"   drums: energy % by band {share} | crest {crest:.1f} dB")


def main():
    lines = json.loads((ROOT / "audio" / "v3" / "lines.json").read_text(encoding="utf-8"))
    build("main", main_timeline(lines), lines, ["b"])
    build("teaser", teaser_timeline(lines), lines, ["b"])


if __name__ == "__main__":
    main()

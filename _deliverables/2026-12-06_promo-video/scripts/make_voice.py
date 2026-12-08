"""Voice lines for the Manasites promo: one WAV per script line (Kokoro, voice af_heart, local CPU).

Usage:  python -I scripts/make_voice.py [line-id ...]     (no ids = every line)

- Reads scripts/voice_script.json. "Manasites" is spoken from a fixed phoneme spelling ("respell"),
  so it is always MAH-nuh-sites, never MAN-uh-sites.
- Writes audio/lines/<id>.wav (24 kHz mono float) and audio/lines.json: each line's exact length,
  peak, clipped-sample count and estimated word timings (for the burned-in captions).
- Word timings: Kokoro reports none, so each line is split at its audible pauses (matched to the
  punctuation), and the words inside a phrase share the phrase time by phoneme count.
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

sys.stdout.reconfigure(encoding="utf-8")
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
MODELS = Path("C:/Users/USER/.cache/kokoro-v1.0")
SR = 24000


def trim(x, thresh=0.004, pad=0.04):
    idx = np.where(np.abs(x) > thresh)[0]
    if not len(idx):
        return x
    a, b = max(0, idx[0] - int(pad * SR)), min(len(x), idx[-1] + int(pad * SR))
    return x[a:b]


def pauses(x, hop=0.01, min_gap=0.07):
    """Internal silent gaps (start, end) in seconds, ignoring the edges."""
    n = int(hop * SR)
    frames = len(x) // n
    rms = np.array([np.sqrt(np.mean(x[i * n:(i + 1) * n] ** 2)) for i in range(frames)])
    voiced = rms[rms > 1e-4]
    thr = max(0.004, 0.06 * float(np.median(voiced))) if len(voiced) else 0.004
    quiet = rms < thr
    gaps, i = [], 0
    while i < frames:
        if quiet[i]:
            j = i
            while j < frames and quiet[j]:
                j += 1
            if i > 3 and j < frames - 3 and (j - i) * hop >= min_gap:
                gaps.append((i * hop, j * hop))
            i = j
        else:
            i += 1
    return gaps


def word_weights(tok, words):
    out = []
    for w in words:
        clean = re.sub(r"[^A-Za-z0-9'\-]", "", w)
        ph = tok.phonemize(clean, "en-us") if clean else ""
        out.append(max(2, len(re.sub(r"[ˈˌː\s.,]", "", ph))))
    return out


def time_words(tok, text, audio):
    words = text.split()
    dur = len(audio) / SR
    weights = word_weights(tok, words)
    # phrase boundaries after words that end with punctuation (not the last word)
    cuts = [i for i, w in enumerate(words[:-1]) if re.search(r"[,.;:?!]$", w)]
    gaps = pauses(audio)
    spans = []  # (first word, last word, start, end)
    if cuts and len(gaps) >= len(cuts):
        # keep the longest gaps, in time order, one per punctuation mark
        best = sorted(sorted(gaps, key=lambda g: g[1] - g[0], reverse=True)[: len(cuts)])
        starts = [0.0] + [g[1] for g in best]
        ends = [g[0] for g in best] + [dur]
        firsts = [0] + [c + 1 for c in cuts]
        lasts = cuts + [len(words) - 1]
        spans = list(zip(firsts, lasts, starts, ends))
        method = "pauses"
    else:
        spans = [(0, len(words) - 1, 0.0, dur)]
        method = "proportional"
    timed = []
    for first, last, s, e in spans:
        total = sum(weights[first:last + 1])
        t = s
        for k in range(first, last + 1):
            d = (e - s) * weights[k] / total
            timed.append({"w": words[k], "start": round(t, 3), "end": round(t + d, 3)})
            t += d
    return timed, method, len(gaps), len(cuts)


def main():
    from kokoro_onnx import Kokoro

    cfg = json.loads((HERE / "voice_script.json").read_text(encoding="utf-8"))
    only = set(sys.argv[1:])
    kokoro = Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))
    tok = kokoro.tokenizer
    out_dir = ROOT / "audio" / "lines"
    out_dir.mkdir(parents=True, exist_ok=True)
    index_path = ROOT / "audio" / "lines.json"
    index = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else {}
    for line in cfg["lines"]:
        if only and line["id"] not in only:
            continue
        ph = tok.phonemize(line["text"], cfg["lang"])
        for word, spelled in cfg["respell"].items():
            default = tok.phonemize(word, cfg["lang"]).rstrip(".")
            ph = ph.replace(default, spelled)
        speed = line.get("speed", cfg["speed"])
        samples, sr = kokoro.create(ph, voice=cfg["voice"], speed=speed, lang=cfg["lang"], is_phonemes=True)
        assert sr == SR, sr
        audio = trim(np.asarray(samples, np.float32))
        path = out_dir / f"{line['id']}.wav"
        sf.write(str(path), audio, SR, subtype="FLOAT")
        words, method, ngaps, ncuts = time_words(tok, line["text"], audio)
        peak = float(np.abs(audio).max())
        index[line["id"]] = {
            "id": line["id"], "text": line["text"], "phonemes": ph, "file": f"audio/lines/{line['id']}.wav",
            "dur": round(len(audio) / SR, 3), "peak": round(peak, 4),
            "peakDb": round(20 * np.log10(max(peak, 1e-9)), 2),
            "clipped": int(np.sum(np.abs(audio) >= 0.999)), "timing": method, "gaps": ngaps, "cuts": ncuts,
            "words": words,
        }
        r = index[line["id"]]
        print(f"{r['id']:7s} {r['dur']:5.2f}s peak {r['peakDb']:6.2f} dB clipped {r['clipped']} timing {method} ({ngaps} gaps/{ncuts} cuts)  {ph}")
    index_path.write_text(json.dumps(index, indent=1, ensure_ascii=False), encoding="utf-8")
    total = sum(v["dur"] for k, v in index.items() if k != "teaser")
    words = sum(len(v["text"].split()) for k, v in index.items() if k != "teaser")
    print(f"main script: {words} words, {total:.1f} s of speech, {words / total * 60:.0f} wpm while speaking")


if __name__ == "__main__":
    main()

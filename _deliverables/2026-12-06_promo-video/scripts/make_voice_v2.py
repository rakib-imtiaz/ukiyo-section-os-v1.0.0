"""v2 voice lines (faster, punchier): one WAV per line in audio/v2/lines/, index in audio/v2/lines.json.

Usage:  python -I scripts/make_voice_v2.py [line-id ...]     (no ids = every line)
        python -I scripts/make_voice_v2.py --retime           (word timings again from the WAVs; no synthesis)

Same voice (Kokoro af_heart, local CPU), same fixed "Manasites" phonemes (MAH-nuh-sites) and the same
word-timing method as make_voice.py (v1); only the script file, the speed and the output folder differ.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import make_voice as v1  # noqa: E402

import re  # noqa: E402

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402

ROOT = HERE.parent
OUT = ROOT / "audio" / "v2"


def time_words(tok, text, audio):
    """Word timings. At this speed some commas get no audible pause, so each punctuation mark is matched
    to the pause nearest its expected time (phoneme-proportional estimate), not simply to the longest
    pauses. A mark with no pause within 0.45 s keeps the proportional time."""
    sr = v1.SR
    words = text.split()
    dur = len(audio) / sr
    weights = v1.word_weights(tok, words)
    ends = np.cumsum(weights) / sum(weights) * dur
    cuts = [i for i, w in enumerate(words[:-1]) if re.search(r"[,.;:?!]$", w)]
    gaps = [g for g in v1.pauses(audio, min_gap=0.04) if g[1] < dur - 0.12]
    bounds, used = [], -1
    for c in cuts:
        cands = [(abs(g[0] - ends[c]), j, g) for j, g in enumerate(gaps) if j > used and abs(g[0] - ends[c]) < 0.45]
        if cands:
            _, j, g = min(cands)
            used = j
            bounds.append((c, g[0], g[1]))
    firsts = [0] + [c + 1 for c, _, _ in bounds]
    lasts = [c for c, _, _ in bounds] + [len(words) - 1]
    starts = [0.0] + [b for _, _, b in bounds]
    stops = [a for _, a, _ in bounds] + [dur]
    # tighten each phrase to its voiced part (drops a soft onset and a trailing breath)
    hop = int(0.01 * sr)
    rms = np.array([np.sqrt(np.mean(audio[i * hop:(i + 1) * hop] ** 2)) for i in range(len(audio) // hop)])
    thr = 0.12 * float(np.median(rms[rms > 1e-4])) if np.any(rms > 1e-4) else 0.0

    def voiced(a, b):
        idx = np.where(rms[int(a / 0.01):int(b / 0.01)] > thr)[0]
        if len(idx) < 3:
            return a, b
        return a + idx[0] * 0.01, a + (idx[-1] + 1) * 0.01

    timed = []
    for first, last, s0, e0 in zip(firsts, lasts, starts, stops):
        s0, e0 = voiced(s0, e0)
        total = sum(weights[first:last + 1])
        t = s0
        for k in range(first, last + 1):
            d = (e0 - s0) * weights[k] / total
            timed.append({"w": words[k], "start": round(t, 3), "end": round(t + d, 3)})
            t += d
    return timed, "pauses-matched" if bounds else "proportional", len(gaps), len(cuts)


def retime():
    from kokoro_onnx import Kokoro

    kokoro = Kokoro(str(v1.MODELS / "kokoro-v1.0.onnx"), str(v1.MODELS / "voices-v1.0.bin"))
    index_path = OUT / "lines.json"
    index = json.loads(index_path.read_text(encoding="utf-8"))
    for lid, r in index.items():
        audio, _ = sf.read(str(ROOT / r["file"]), dtype="float32")
        r["words"], r["timing"], r["gaps"], r["cuts"] = time_words(kokoro.tokenizer, r["text"], audio)
        print(f"{lid:7s} {r['timing']:15s} " + " ".join(f"{w['w']}@{w['start']:.2f}" for w in r["words"]))
    index_path.write_text(json.dumps(index, indent=1, ensure_ascii=False), encoding="utf-8")


def main():
    if sys.argv[1:] == ["--retime"]:
        return retime()
    from kokoro_onnx import Kokoro

    cfg = json.loads((HERE / "voice_script_v2.json").read_text(encoding="utf-8"))
    only = set(sys.argv[1:])
    kokoro = Kokoro(str(v1.MODELS / "kokoro-v1.0.onnx"), str(v1.MODELS / "voices-v1.0.bin"))
    tok = kokoro.tokenizer
    (OUT / "lines").mkdir(parents=True, exist_ok=True)
    index_path = OUT / "lines.json"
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
        assert sr == v1.SR, sr
        audio = v1.trim(np.asarray(samples, np.float32))
        path = OUT / "lines" / f"{line['id']}.wav"
        sf.write(str(path), audio, v1.SR, subtype="FLOAT")
        words, method, ngaps, ncuts = time_words(tok, line["text"], audio)
        peak = float(np.abs(audio).max())
        index[line["id"]] = {
            "id": line["id"], "text": line["text"], "phonemes": ph, "file": f"audio/v2/lines/{line['id']}.wav",
            "speed": speed, "dur": round(len(audio) / v1.SR, 3), "peak": round(peak, 4),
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

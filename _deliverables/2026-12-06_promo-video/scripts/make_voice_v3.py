"""v3 voice lines: the v2 lines are reused as they are; only new or changed lines are made.

Usage:  python -I scripts/make_voice_v3.py

Reads scripts/voice_script_v3.json. A line whose id and words match audio/v2/lines.json keeps its v2 WAV
(audio/v2/lines/<id>.wav). Any other line is made with the same voice, speed and word timing as v2
(Kokoro af_heart, local CPU) into audio/v3/lines/<id>.wav. Index: audio/v3/lines.json.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import make_voice as v1  # noqa: E402
import make_voice_v2 as v2  # noqa: E402

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402

ROOT = HERE.parent
OUT = ROOT / "audio" / "v3"


def main():
    cfg = json.loads((HERE / "voice_script_v3.json").read_text(encoding="utf-8"))
    old = json.loads((ROOT / "audio" / "v2" / "lines.json").read_text(encoding="utf-8"))
    (OUT / "lines").mkdir(parents=True, exist_ok=True)
    index, todo = {}, []
    for line in cfg["lines"]:
        prev = old.get(line["id"])
        if prev and prev["text"] == line["text"]:
            index[line["id"]] = prev
            print(f"{line['id']:7s} reused  {prev['file']}")
        else:
            todo.append(line)
    if todo:
        from kokoro_onnx import Kokoro

        kokoro = Kokoro(str(v1.MODELS / "kokoro-v1.0.onnx"), str(v1.MODELS / "voices-v1.0.bin"))
        tok = kokoro.tokenizer
        for line in todo:
            ph = tok.phonemize(line["text"], cfg["lang"])
            for word, spelled in cfg["respell"].items():
                ph = ph.replace(tok.phonemize(word, cfg["lang"]).rstrip("."), spelled)
            speed = line.get("speed", cfg["speed"])
            samples, sr = kokoro.create(ph, voice=cfg["voice"], speed=speed, lang=cfg["lang"], is_phonemes=True)
            assert sr == v1.SR, sr
            audio = v1.trim(np.asarray(samples, np.float32))
            path = OUT / "lines" / f"{line['id']}.wav"
            sf.write(str(path), audio, v1.SR, subtype="FLOAT")
            words, method, ngaps, ncuts = v2.time_words(tok, line["text"], audio)
            peak = float(np.abs(audio).max())
            index[line["id"]] = {
                "id": line["id"], "text": line["text"], "phonemes": ph, "file": f"audio/v3/lines/{line['id']}.wav",
                "speed": speed, "dur": round(len(audio) / v1.SR, 3), "peak": round(peak, 4),
                "peakDb": round(20 * np.log10(max(peak, 1e-9)), 2), "clipped": int(np.sum(np.abs(audio) >= 0.999)),
                "timing": method, "gaps": ngaps, "cuts": ncuts, "words": words,
            }
            r = index[line["id"]]
            print(f"{r['id']:7s} NEW {r['dur']:5.2f}s peak {r['peakDb']:6.2f} dB timing {method}  " + " ".join(f"{w['w']}@{w['start']:.2f}" for w in words))
    (OUT / "lines.json").write_text(json.dumps(index, indent=1, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()

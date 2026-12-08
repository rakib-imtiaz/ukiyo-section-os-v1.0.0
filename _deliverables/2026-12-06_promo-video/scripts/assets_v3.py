"""v3: image sizes for the Remotion project (src/data/v3-assets.json) and two crops.

Usage:  python -I scripts/assets_v3.py
- public/cap/v3/livecode-win.png: the code window only (no title above it)
- src/data/v3-assets.json: {"images": {path: [w, h]}, "sequences": {dir: count}} for public/cap/v3
"""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CAP = ROOT / "public" / "cap" / "v3"

lc = Image.open(CAP / "livecode.png")
lc.crop((0, 103, lc.width, lc.height)).save(CAP / "livecode-win.png")
px = lc.convert("RGB")
print("code bg", px.getpixel((1500, 500)), "lower bg", px.getpixel((1500, 1000)), "line-1 bg", px.getpixel((1500, 230)))

images, seqs = {}, {}
for p in sorted(CAP.rglob("*.png")):
    key = "cap/v3/" + p.relative_to(CAP).as_posix()
    with Image.open(p) as im:
        images[key] = list(im.size)
for d in sorted(x for x in CAP.iterdir() if x.is_dir()):
    seqs["cap/v3/" + d.name] = len(list(d.glob("*.png")))
for k in ["cap/site/home-phone.webp"]:
    with Image.open(ROOT / "public" / k) as im:
        images[k] = list(im.size)
(ROOT / "src" / "data" / "v3-assets.json").write_text(json.dumps({"images": images, "sequences": seqs}, indent=1), encoding="utf-8")
print(len(images), "images;", seqs)

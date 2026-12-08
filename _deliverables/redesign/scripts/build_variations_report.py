# Builds the "home screen variations" pick-list from the ChatGPT images (dashboard redesign, step 1b).
#   python _deliverables/redesign/scripts/build_variations_report.py
#   node   _deliverables/redesign/scripts/render.mjs variations
# Reads  _deliverables/redesign/chatgpt/images/*.png and chatgpt/crops/*.png
# Writes _deliverables/redesign/report-build/variations.html (fonts and pictures inlined)
import base64, html, io
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
CG = ROOT / '_deliverables/redesign/chatgpt'
OUT = ROOT / '_deliverables/redesign/report-build/variations.html'
FONTS = {
  'Sora': [(ROOT / '_deliverables/2026-12-06_promo-video/public/fonts/sora-latin.woff2', '100 800')],
  'Inter': [(ROOT / f'node_modules/@fontsource/inter/files/inter-latin-{w}-normal.woff2', str(w)) for w in (400, 500, 600, 700)],
}

# Sheet letter -> (file, note). Order = the order ChatGPT made them.
SHEETS = [
  ('A', 's2-grid-12-variants-v1a.png', 'First answer, image 1. Made before your note about the fonts.'),
  ('B', 's2-grid-12-variants-v1b.png', 'First answer, image 2. Made before your note about the fonts.'),
  ('C', 's3-grid-12-variants-v2.png', 'Second answer, image 1. After the font note.'),
  ('D', 's3-grid-12-variants-v3.png', 'Second answer, image 2.'),
  ('E', 's3-grid-12-variants-v4.png', 'Second answer, image 3.'),
  ('F', 's3-grid-12-variants-v5.png', 'Second answer, image 4.'),
  ('G', 's3-grid-12-variants-v6.png', 'Second answer, image 5.'),
  ('H', 's3-grid-12-variants-v7.png', 'Second answer, image 6.'),
]

# Shortlist crops (chatgpt/crops/<code>.png) with one line each. The first one is the default pick.
SHORTLIST = [
  ('H-06', 'Minimal Black & White', 'Big headline on the left, build counts as a quiet list on the right. No sidebar. The most distinctive layout.'),
  ('H-12', 'Onyx & Mint', 'The same idea in dark mode. The mint button is the only colour.'),
  ('E-10', 'Burgundy + Beige (Editorial)', 'Serif heading on a warm paper tone. Feels premium, less like a SaaS template.'),
  ('E-06', 'Monochrome (Minimal)', 'Top menu only, a big title and one clean list with match bars.'),
  ('G-07', 'Charcoal + Mint (Minimal Dark)', 'Dark, thin icon rail, builds shown as 2 x 2 cards with photos.'),
  ('F-07', 'Midnight + Emerald (Dark)', 'Green-black, top menu, one list with status pills.'),
  ('D-11', 'Deep Blue + Cyan (Dark Professional)', 'Navy with cyan accents, icon rail and filter pills.'),
]


def font_css():
  out = []
  for family, files in FONTS.items():
    for path, weight in files:
      data = base64.b64encode(path.read_bytes()).decode()
      out.append(f"@font-face{{font-family:'{family}';src:url(data:font/woff2;base64,{data}) format('woff2');font-weight:{weight};font-style:normal;font-display:block}}")
  return '\n'.join(out)


def uri(path, width=None, quality=90):
  img = Image.open(path).convert('RGB')
  if width and img.width > width:
    img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
  buf = io.BytesIO()
  img.save(buf, 'JPEG', quality=quality, optimize=True, progressive=True)
  return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()


e = lambda s: html.escape(s, quote=True)

CSS = '''
@page { size: A4 landscape; margin: 11mm 12mm 13mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 400 10pt/1.45 Inter, Arial, sans-serif; color: #15171C; }
h1, h2, h3 { font-family: Sora, Inter, sans-serif; margin: 0; letter-spacing: -0.01em; }
h1 { font-size: 25pt; font-weight: 650; line-height: 1.15; }
h2 { font-size: 15pt; font-weight: 600; }
h3 { font-size: 10.5pt; font-weight: 600; }
p { margin: 0; }
.page { page-break-after: always; break-after: page; height: 183mm; position: relative; overflow: hidden; }
.page:last-child { page-break-after: auto; break-after: auto; }
.eyebrow { font: 600 7.5pt/1 Inter, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #6B7080; margin-bottom: 3mm; }
.muted { color: #6B7080; }
.cover { display: grid; grid-template-columns: 1fr 128mm; gap: 12mm; align-items: start; padding-top: 6mm; }
.lead { font-size: 12pt; line-height: 1.5; margin-top: 5mm; max-width: 125mm; }
.facts { margin: 7mm 0 0; padding: 0; list-style: none; }
.facts li { padding: 2.4mm 0; border-top: 1px solid #E6E8EE; display: grid; grid-template-columns: 34mm 1fr; gap: 4mm; }
.facts b { font-weight: 600; }
.howto { margin-top: 7mm; padding: 5mm 6mm; border-radius: 3mm; background: #15171C; color: #fff; }
.howto .code { font: 600 18pt/1 Sora, sans-serif; letter-spacing: .02em; }
.howto p { color: #C9CCD6; margin-top: 2mm; }
figure { margin: 0; }
.shot { border: 1px solid #E1E4EA; border-radius: 2mm; overflow: hidden; background: #fff; }
.shot img { display: block; width: 100%; }
.card .shot img { aspect-ratio: 380 / 330; object-fit: cover; object-position: top center; }
.cap { margin-top: 2mm; font-size: 8.5pt; }
.head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4mm; }
.letter { font: 700 30pt/1 Sora, sans-serif; margin-right: 4mm; }
.sheet { display: flex; align-items: baseline; }
.sheetimg { width: 236mm; margin: 0 auto; }
.grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5mm 5mm; }
.card { position: relative; }
.card .code { font: 700 11pt/1 Sora, sans-serif; }
.card .name { font-weight: 600; font-size: 8.5pt; margin-top: 1mm; }
.card p { font-size: 8pt; line-height: 1.35; color: #4A4F5C; margin-top: 1mm; }
.pick { position: absolute; top: 2mm; right: 2mm; background: #15171C; color: #fff; font: 600 7pt/1 Inter, sans-serif; letter-spacing: .06em; text-transform: uppercase; padding: 1.4mm 2mm; border-radius: 1mm; }
.decide { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; margin-top: 6mm; }
.opt { border: 1px solid #DADDE4; border-radius: 3mm; padding: 5mm; }
.opt.def { border: 1.5px solid #15171C; }
.opt .say { font: 600 14pt/1.2 Sora, sans-serif; margin: 3mm 0 2mm; }
.steps { margin: 8mm 0 0; padding: 0; list-style: none; counter-reset: s; display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; }
.steps li { counter-increment: s; padding-top: 3mm; border-top: 2px solid #15171C; }
.steps li::before { content: counter(s); font: 700 13pt/1 Sora, sans-serif; display: block; margin-bottom: 2mm; }
.note { margin-top: 7mm; font-size: 8.5pt; color: #6B7080; }
'''


def cover():
  start = uri(CG / 'images/s1-home-first-redesign.png', 1100)
  facts = [
    ('You asked for', '10 to 20 home screens with new layouts and new colours. Professional, flat, no 3D.'),
    ('ChatGPT made', '96 variants on 8 sheets, 12 per sheet. It put 12 on each image instead of making separate images.'),
    ('Sheets A and B', 'Made before your note about the fonts.'),
    ('Sheets C to H', 'Made after it. The type is cleaner.'),
    ('Please note', 'These are AI pictures. Some small text is garbled and the store photos are samples. Judge the layout and the colours, not the words.'),
  ]
  li = ''.join(f'<li><b>{e(a)}</b><span>{e(b)}</span></li>' for a, b in facts)
  return f'''<section class="page"><div class="cover">
  <div>
    <div class="eyebrow">Manasites dashboard redesign · 6 Dec 2026</div>
    <h1>Home screen variations:<br>pick the one you like</h1>
    <p class="lead">ChatGPT saw only screenshots of the current dashboard and the words "redesign it, professional and super clean". Then it made new layouts and colour sets.</p>
    <ul class="facts">{li}</ul>
    <div class="howto"><div class="code">Reply with a code, e.g. H-06</div><p>The letter is the sheet, the number is the variant on it. My shortlist is on the next page.</p></div>
  </div>
  <figure><div class="shot"><img src="{start}"></div><figcaption class="cap muted">The starting point: ChatGPT's first redesign. You liked the direction but not the colours.</figcaption></figure>
</div></section>'''


def shortlist():
  cards = []
  for i, (code, name, line) in enumerate(SHORTLIST):
    pick = '<span class="pick">My pick</span>' if i == 0 else ''
    img = uri(CG / f'crops/{code}.png', quality=93)
    cards.append(f'<figure class="card"><div class="shot"><img src="{img}"></div>{pick}'
                 f'<div class="cap"><div class="code">{code}</div><div class="name">{e(name)}</div><p>{e(line)}</p></div></figure>')
  return f'''<section class="page">
  <div class="head"><div><div class="eyebrow">Shortlist</div><h2>The 7 I would look at first</h2></div>
  <span class="muted">Picked for: clean, flat, and not the usual sidebar + stat cards template.</span></div>
  <div class="grid">{''.join(cards)}</div>
</section>'''


def sheets():
  out = []
  for letter, file, note in SHEETS:
    img = uri(CG / f'images/{file}', quality=90)
    out.append(f'''<section class="page">
  <div class="head"><div class="sheet"><span class="letter">{letter}</span><div><div class="eyebrow" style="margin:0 0 1.5mm">Sheet {letter} · variants {letter}-01 to {letter}-12</div><span class="muted">{e(note)}</span></div></div>
  <span class="muted">Each variant has its number and colour name in its top-left corner.</span></div>
  <div class="sheetimg shot"><img src="{img}"></div>
</section>''')
  return ''.join(out)


def decide():
  return '''<section class="page">
  <div class="eyebrow">Your decision</div>
  <h2>What to reply</h2>
  <div class="decide">
    <div class="opt def"><div class="eyebrow">Option 1 · default</div><div class="say">"H-06"</div><p>Pick one variant by its code. If you have no strong view, I go with <b>H-06</b> (Minimal Black &amp; White).</p></div>
    <div class="opt"><div class="eyebrow">Option 2</div><div class="say">"Layout H-06, colours D-11"</div><p>Mix the layout of one variant with the colours of another.</p></div>
    <div class="opt"><div class="eyebrow">Option 3</div><div class="say">"None, because …"</div><p>Tell me what is wrong. I ask ChatGPT for another round with your notes.</p></div>
  </div>
  <h3 style="margin-top:10mm">After you pick</h3>
  <ol class="steps">
    <li>ChatGPT draws your pick full size, plus the other 5 screens in the same style: new build, build in progress, finished build, compare view, credits and settings.</li>
    <li>I build the new design in the app and test it on my computer at every screen width.</li>
    <li>You check it. Nothing goes live until you say "deploy".</li>
  </ol>
  <p class="note">All 96 variants are saved as images in the project, so we can come back to any of them later.</p>
</section>'''


doc = f'''<!doctype html><html><head><meta charset="utf-8"><title>Manasites home screen variations</title>
<style>{font_css()}\n{CSS}</style></head><body>
{cover()}{shortlist()}{sheets()}{decide()}
</body></html>'''
OUT.write_text(doc, encoding='utf-8')
print('wrote', OUT, f'{len(doc) / 1e6:.1f} MB')

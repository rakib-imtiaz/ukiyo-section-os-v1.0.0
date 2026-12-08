# Builds the redesign plan PDF from the Markdown plan (step 1 of the dashboard redesign).
#   python _deliverables/redesign/scripts/build_report.py
# Reads  _deliverables/reports/Manasites dashboard redesign plan.md
# Writes _deliverables/redesign/report-build/plan.html (fonts and pictures inlined)
# The PDF itself is printed by print_pdf.mjs (headless Chrome over CDP).
# Small Markdown subset on purpose: headings, paragraphs, lists, tables, images, block quotes
# (decision cards), and <!-- cols --> / <!-- col --> / <!-- /cols --> / <!-- pagebreak --> markers.
import base64, html, io, re, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
MD = ROOT / '_deliverables/reports/Manasites dashboard redesign plan.md'
OUT = ROOT / '_deliverables/redesign/report-build/plan.html'
FONTS = {
  'Sora': [(ROOT / '_deliverables/2026-12-06_promo-video/public/fonts/sora-latin.woff2', '100 800')],
  'Inter': [(ROOT / f'node_modules/@fontsource/inter/files/inter-latin-{w}-normal.woff2', str(w)) for w in (400, 500, 600, 700)],
  'DM Mono': [(ROOT / f'node_modules/@fontsource/dm-mono/files/dm-mono-latin-{w}-normal.woff2', str(w)) for w in (400, 500)],
}

def font_css():
  out = []
  for family, files in FONTS.items():
    for path, weight in files:
      data = base64.b64encode(path.read_bytes()).decode()
      out.append(f"@font-face{{font-family:'{family}';src:url(data:font/woff2;base64,{data}) format('woff2');font-weight:{weight};font-style:normal;font-display:block}}")
  return '\n'.join(out)

def picture(src, title):
  """Returns (data-uri, width, height). Title 'h=1200' crops the top part; 'w=900' sets the output width."""
  path = (MD.parent / src).resolve()
  if not path.exists():
    print('  ! missing picture', src); return None
  img = Image.open(path).convert('RGB')
  opts = dict(re.findall(r'(\w+)=(\d+)', title or ''))
  if 'h' in opts and img.height > int(opts['h']): img = img.crop((0, 0, img.width, int(opts['h'])))
  target = int(opts.get('w', 1100 if img.width > 700 else 560))
  if img.width > target: img = img.resize((target, round(img.height * target / img.width)), Image.LANCZOS)
  buf = io.BytesIO(); img.save(buf, 'JPEG', quality=int(opts.get('q', 82)), optimize=True, progressive=True)
  return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode(), img.width, img.height

def inline(text):
  t = html.escape(text, quote=False)
  t = re.sub(r'`([^`]+)`', lambda m: f'<code>{m.group(1)}</code>', t)
  t = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', t)
  t = re.sub(r'(?<![*\w])\*([^*\n]+)\*(?!\w)', r'<em>\1</em>', t)
  t = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', r'<a href="\2">\1</a>', t)
  t = t.replace(' -- ', ' – ').replace('->', '→')
  return t

IMG = re.compile(r'^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$')

def figure_row(lines):
  items, ratio, hmm = [], 0.0, None
  for line in lines:
    m = IMG.match(line.strip())
    opts = dict(re.findall(r'(\w+)=(\d+)', m.group(3) or ''))
    if 'hmm' in opts: hmm = int(opts['hmm'])
    pic = picture(m.group(2), m.group(3))
    if not pic: continue
    uri, w, h = pic
    ratio += w / h
    items.append(f'<figure style="flex:{w / h:.4f} 1 0"><img src="{uri}" alt="{html.escape(m.group(1))}"><figcaption>{inline(m.group(1))}</figcaption></figure>')
  # hmm=<mm>: the picture height to aim for; the row gets the width that gives it (never wider than the space).
  style = f' style="width:{ratio * hmm + 4 * (len(items) - 1):.1f}mm"' if hmm else ''
  return f'<div class="figs"{style}>{"".join(items)}</div>'

def table(lines):
  rows = [[c.strip() for c in l.strip().strip('|').split('|')] for l in lines]
  head, body = rows[0], [r for r in rows[2:]]
  def cell(c):
    out = inline(c)
    # A colour code in a table cell gets a swatch chip.
    return re.sub(r'<code>(#[0-9A-Fa-f]{6})</code>', r'<span class="chip" style="background:\1"></span><code>\1</code>', out)
  th = ''.join(f'<th>{cell(c)}</th>' for c in head)
  tb = ''.join('<tr>' + ''.join(f'<td>{cell(c)}</td>' for c in r) + '</tr>' for r in body)
  return f'<table><thead><tr>{th}</tr></thead><tbody>{tb}</tbody></table>'

def blocks(lines):
  out, i = [], 0
  slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
  while i < len(lines):
    line = lines[i]; s = line.strip()
    if not s: i += 1; continue
    if s == '<!-- pagebreak -->': out.append('<div class="pb"></div>'); i += 1; continue
    m = re.match(r'^<!-- cols(?:\s+(\d+))? -->$', s)
    if m:
      left = int(m.group(1) or 50)
      out.append(f'<div class="cols" style="grid-template-columns:minmax(0,{left}fr) minmax(0,{100 - left}fr)"><div class="col">'); i += 1; continue
    if s == '<!-- col -->': out.append('</div><div class="col">'); i += 1; continue
    if s == '<!-- /cols -->': out.append('</div></div>'); i += 1; continue
    if s.startswith('<!--'): i += 1; continue
    m = re.match(r'^(#{1,4})\s+(.*)$', s)
    if m:
      n = len(m.group(1)); text = m.group(2)
      cls = ' class="page"' if n == 2 else ''
      out.append(f'<h{n} id="{slug(text)}"{cls}>{inline(text)}</h{n}>'); i += 1; continue
    if IMG.match(s):
      group = []
      while i < len(lines) and IMG.match(lines[i].strip()): group.append(lines[i]); i += 1
      out.append(figure_row(group)); continue
    if s.startswith('|'):
      group = []
      while i < len(lines) and lines[i].strip().startswith('|'): group.append(lines[i]); i += 1
      out.append(table(group)); continue
    if s.startswith('>'):
      group = []
      while i < len(lines) and lines[i].strip().startswith('>'): group.append(re.sub(r'^\s*>\s?', '', lines[i])); i += 1
      out.append(f'<div class="card">{blocks(group)}</div>'); continue
    if re.match(r'^[-*]\s+', s) or re.match(r'^\d+\.\s+', s):
      ordered = bool(re.match(r'^\d+\.', s)); items = []
      while i < len(lines):
        l = lines[i]
        if re.match(r'^\s*([-*]|\d+\.)\s+', l):
          indent = len(l) - len(l.lstrip())
          text = re.sub(r'^\s*([-*]|\d+\.)\s+', '', l)
          items.append([indent, text]); i += 1
        elif l.strip() and items and l.startswith('  ') and not l.strip().startswith(('#', '|', '>', '!')):
          items[-1][1] += ' ' + l.strip(); i += 1
        else: break
      html_items, depth_open = [], False
      tag = 'ol' if ordered else 'ul'
      for indent, text in items:
        if indent >= 2 and not depth_open: html_items.append('<ul class="sub">'); depth_open = True
        if indent < 2 and depth_open: html_items.append('</ul>'); depth_open = False
        html_items.append(f'<li>{inline(text)}</li>')
      if depth_open: html_items.append('</ul>')
      out.append(f'<{tag}>{"".join(html_items)}</{tag}>'); continue
    if s.startswith('<'):
      group = []
      while i < len(lines) and lines[i].strip(): group.append(lines[i]); i += 1
      out.append('\n'.join(group)); continue
    para = []
    while i < len(lines) and lines[i].strip() and not re.match(r'^(#|\||>|[-*]\s|\d+\.\s|!\[|<)', lines[i].strip()):
      para.append(lines[i].strip()); i += 1
    out.append(f'<p>{inline(" ".join(para))}</p>')
  return '\n'.join(out)

CSS = r"""
@page { size: A4 landscape; margin: 13mm 15mm 14mm; }
:root { --ink:#16181F; --ink-2:#4A4F5E; --ink-3:#7A7F8E; --paper:#FFFFFF; --porcelain:#F4F3EE; --line:#E3E1DA; --blue:#4055E8; --lime:#D9F24A; --night:#0E1016; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin:0; font: 400 10pt/1.5 'Inter', sans-serif; color: var(--ink); background: var(--paper); font-feature-settings: 'cv11','ss01'; }
h1 { font: 700 30pt/1.08 'Sora', sans-serif; letter-spacing: -0.025em; margin: 0 0 6mm; }
h2 { font: 650 19pt/1.15 'Sora', sans-serif; letter-spacing: -0.02em; margin: 0 0 4mm; padding-top: 1mm; break-before: page; }
h2::before { content:''; display:block; width: 14mm; height: 1.2mm; border-radius: 1mm; background: linear-gradient(90deg, var(--blue) 0 70%, var(--lime) 70%); margin-bottom: 4mm; }
h3 { font: 600 11.5pt/1.3 'Sora', sans-serif; margin: 5mm 0 2mm; letter-spacing: -0.01em; break-after: avoid; }
h4 { font: 600 10pt/1.3 'Inter', sans-serif; margin: 4mm 0 1.5mm; color: var(--ink-2); text-transform: none; }
p { margin: 0 0 2.6mm; max-width: 190mm; }
ul, ol { margin: 0 0 3mm; padding-left: 5mm; max-width: 200mm; }
li { margin: 0 0 1.1mm; }
ul.sub { margin: 1mm 0 1mm; }
strong { font-weight: 600; }
code { font: 500 8.6pt 'DM Mono', monospace; background: #F1F0EA; border-radius: 3px; padding: 0 3px; }
a { color: var(--blue); text-decoration: none; }
table { border-collapse: collapse; margin: 1mm 0 4mm; font-size: 9pt; break-inside: avoid; }
th { text-align: left; font-weight: 600; color: var(--ink-2); border-bottom: 1.2px solid var(--ink); padding: 1.6mm 4mm 1.6mm 0; }
td { border-bottom: 1px solid var(--line); padding: 1.5mm 4mm 1.5mm 0; vertical-align: top; }
.chip { display:inline-block; width: 4mm; height: 4mm; border-radius: 1mm; vertical-align: -0.8mm; margin-right: 1.6mm; box-shadow: inset 0 0 0 1px rgba(0,0,0,.12); }
.figs { display: flex; gap: 4mm; align-items: flex-start; margin: 2mm 0 4mm; break-inside: avoid; max-width: 100%; }
figure { margin: 0; min-width: 0; }
figure img { display:block; width: 100%; border-radius: 2mm; box-shadow: 0 0 0 1px rgba(22,24,31,.14), 0 2px 6px rgba(22,24,31,.08); }
figcaption { font-size: 8pt; color: var(--ink-3); margin-top: 1.4mm; line-height: 1.35; }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; break-inside: avoid; }
.cols p, .cols ul, .cols ol { max-width: none; }
.cols > .col > h3:first-child { margin-top: 1mm; }
.card { border: 1px solid var(--line); border-left: 1.4mm solid var(--blue); border-radius: 2mm; padding: 3mm 4.5mm 1mm; margin: 0 0 3.5mm; break-inside: avoid; background: #FBFBF8; }
.card p:first-child { margin-bottom: 1.6mm; }
.pb { break-after: page; }
.cover { height: 178mm; display: flex; flex-direction: column; justify-content: space-between; background: var(--night); color: #F4F3EE; margin: -13mm -15mm 0; padding: 18mm 18mm 16mm; break-after: page; }
.cover h1 { color: #F4F3EE; font-size: 38pt; max-width: 200mm; margin-bottom: 5mm; }
.cover .kicker { font: 500 9pt 'DM Mono', monospace; letter-spacing: .08em; text-transform: uppercase; color: #8B93F8; }
.cover .lede { font-size: 13pt; line-height: 1.45; color: #C9CCD6; max-width: 175mm; }
.cover .meta { font-size: 9pt; color: #8A90A0; display:flex; gap: 10mm; }
.cover .mark { font: 700 22pt 'Sora', sans-serif; letter-spacing: -0.03em; }
.cover .mark i { display:inline-block; width: 2.6mm; height: 2.6mm; border-radius: 50%; background: var(--lime); margin-left: .6mm; }
"""

def build():
  md = MD.read_text(encoding='utf-8')
  # The first block (until the first '## ') is the cover.
  head, _, rest = md.partition('\n## ')
  rest = '## ' + rest
  title = re.search(r'^# (.+)$', head, re.M).group(1)
  lede_lines = [l.strip() for l in head.splitlines() if l.strip() and not l.startswith('#') and not l.startswith('<!--')]
  meta = [l for l in lede_lines if l.startswith('*') and l.endswith('*')]
  lede = [l for l in lede_lines if l not in meta]
  cover = f"""<section class="cover"><div><div class="mark">manasites<i></i></div></div>
<div><div class="kicker">Dashboard redesign · step 1 of 3 · for approval</div><h1>{inline(title)}</h1>
<div class="lede">{'<br><br>'.join(inline(l) for l in lede)}</div></div>
<div class="meta">{''.join(f'<span>{inline(m.strip("*"))}</span>' for m in meta)}</div></section>"""
  body = blocks(rest.splitlines())
  doc = f"<!DOCTYPE html><html lang=en><head><meta charset=utf-8><title>{html.escape(title)}</title><style>{font_css()}\n{CSS}</style></head><body>{cover}{body}</body></html>"
  OUT.parent.mkdir(parents=True, exist_ok=True)
  OUT.write_text(doc, encoding='utf-8')
  print('wrote', OUT, f'{OUT.stat().st_size/1e6:.1f} MB')

def boards():
  src = ROOT / '_deliverables/redesign/wireframes/boards.src.html'
  out = src.with_name('boards.html')
  out.write_text(src.read_text(encoding='utf-8').replace('/*FONTS*/', font_css()), encoding='utf-8')
  print('wrote', out)

if __name__ == '__main__':
  boards() if 'boards' in sys.argv[1:] else build()

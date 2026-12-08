"""Manasites update for Patrick (2 December 2026): costs, quality check, price proposal, decisions.
   python visual_report.py <out.html> <font.woff2>
   Built from the Manahouse visual-report pattern (charts, flow, roadmap, decision cards).
   No tech stack, AI vendor or model names: capabilities only."""
import base64, html, io, pathlib, sys
from PIL import Image

OUT, FONT = sys.argv[1:3]
HERE = pathlib.Path(__file__).parent
E = html.escape

BRAND, BRAND_SOFT, ACCENT = "#3730A3", "#ECEBFB", "#C7D2FE"
INK, INK2, INK3, LINE, FILL = "#151827", "#3F4356", "#6B6F82", "#DCDDE5", "#F4F4F8"
NEUTRAL_BAR = "#B9BBC8"
S1, S2, S3, S4 = "#2a78d6", "#eb6834", "#1baf7a", "#eda100"
GOOD, WARN, BAD = "#0ca30c", "#fab219", "#d03b3b"
W = 688


def money(v):
    return f"${v:,.0f}" if v >= 100 or v == 0 or float(v).is_integer() else f"${v:,.2f}"


def img(name, width=900):
    """A proof picture, shrunk and stored as JPEG inside the page."""
    pic = Image.open(HERE / "img" / name).convert("RGB")
    if pic.width > width:
        pic = pic.resize((width, round(pic.height * width / pic.width)))
    buf = io.BytesIO()
    pic.save(buf, "JPEG", quality=82)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def hbar(rows, vmax, label_w=240, row_h=32, highlight=(), ticks=4):
    plot_w = W - label_w - 80
    h = row_h * len(rows) + 30
    out = [f'<svg viewBox="0 0 {W} {h}" width="100%" role="img" aria-label="bar chart">']
    for q in range(ticks + 1):
        x = label_w + plot_w * q / ticks
        out.append(f'<line x1="{x:.1f}" y1="6" x2="{x:.1f}" y2="{h-22}" stroke="{LINE}" stroke-width="1"/>')
        out.append(f'<text x="{x:.1f}" y="{h-8}" font-size="10" fill="{INK3}" text-anchor="middle">{money(vmax*q/ticks)}</text>')
    for i, (label, v, sub) in enumerate(rows):
        y = 8 + i * row_h
        bw = max(4, plot_w * v / vmax)
        on = label in highlight
        col = BRAND if on else NEUTRAL_BAR
        out.append(f'<text x="0" y="{y+12}" font-size="11.3" font-weight="{"650" if on else "500"}" fill="{INK}">{E(label)}</text>')
        if sub:
            out.append(f'<text x="0" y="{y+25}" font-size="9.4" fill="{INK3}">{E(sub)}</text>')
        out.append(f'<rect x="{label_w}" y="{y+4}" width="{bw:.1f}" height="18" rx="4" fill="{col}"/>')
        out.append(f'<text x="{label_w+bw+6:.1f}" y="{y+17}" font-size="11.3" font-weight="650" fill="{INK}">{money(v)}</text>')
    out.append("</svg>")
    return "".join(out)


def stack_bar(parts, note):
    """One 100% bar; the amount sits under each segment (names are in the legend)."""
    total = sum(v for _, v, _ in parts)
    out = [f'<svg viewBox="0 0 {W} 78" width="100%" role="img" aria-label="cost breakdown">']
    x = 0
    for name, v, col in parts:
        w = W * v / total
        out.append(f'<rect x="{x+1:.1f}" y="4" width="{max(1, w-2):.1f}" height="30" rx="4" fill="{col}"/>')
        out.append(f'<text x="{x + w / 2:.1f}" y="52" font-size="11.3" font-weight="650" fill="{INK}" text-anchor="middle">{money(v)}</text>')
        x += w
    out.append(f'<text x="0" y="72" font-size="9.4" fill="{INK3}">{E(note)}</text>')
    out.append("</svg>")
    return "".join(out)


def box(x, y, w, h, title, sub="", tone="plain", num=None):
    fills = {"plain": ("#FFFFFF", LINE), "brand": (BRAND_SOFT, BRAND), "warn": ("#FFF6E5", "#E3A92B"), "dark": (BRAND, BRAND)}
    f, s = fills[tone]
    tc = "#FFFFFF" if tone == "dark" else INK
    sc = "#E0E2FF" if tone == "dark" else INK2
    o = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{f}" stroke="{s}" stroke-width="1.3"/>']
    tx = x + 10
    if num is not None:
        o.append(f'<circle cx="{x+16}" cy="{y+17}" r="9" fill="{BRAND if tone != "dark" else ACCENT}"/>')
        o.append(f'<text x="{x+16}" y="{y+21}" font-size="10.5" font-weight="700" fill="{"#FFFFFF" if tone != "dark" else BRAND}" text-anchor="middle">{num}</text>')
        tx = x + 31
    o.append(f'<text x="{tx}" y="{y+21}" font-size="11.2" font-weight="650" fill="{tc}">{E(title)}</text>')
    for i, line in enumerate(sub.split("\n") if sub else []):
        o.append(f'<text x="{x+10}" y="{y+38+i*13}" font-size="9.6" fill="{sc}">{E(line)}</text>')
    return "".join(o)


def _mk(i, c):
    return f'<marker id="{i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>'


DEFS = '<defs>' + _mk("ah", INK3) + _mk("ahg", GOOD) + '</defs>'


def arrow(x1, y1, x2, y2, color=INK3):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="1.6" marker-end="url(#{"ahg" if color == GOOD else "ah"})"/>'


def build_flow():
    bw, bh = 125, 66
    xs = [0, 141, 282, 423, 564]
    steps = [("Build pages", "one short AI step\nper kind of page"), ("Free check", "compare the theme\nwith the website"),
             ("Short fixes", "fix steps grouped\nby page type"), ("Check again", "only proven\nimprovements count"),
             ("Keep the best", "stop when another\nround can't pay off")]
    o = [f'<svg viewBox="0 0 {W} 128" width="100%" role="img" aria-label="how a build runs">', DEFS]
    for i, (t, s) in enumerate(steps):
        o.append(box(xs[i], 8, bw, bh, t, s, "dark" if i == 4 else ("brand" if i == 1 else "plain"), i + 1))
        if i < 4:
            o.append(arrow(xs[i] + bw + 2, 8 + bh / 2, xs[i + 1] - 3, 8 + bh / 2))
    o.append(f'<path d="M{xs[3]+bw/2},{8+bh+2} V{8+bh+30} H{xs[2]+bw/2} V{8+bh+5}" fill="none" stroke="{INK3}" stroke-width="1.4" stroke-dasharray="4 3" marker-end="url(#ah)"/>')
    o.append(f'<text x="{(xs[2]+xs[3])/2+bw/2}" y="{8+bh+44}" font-size="9.4" fill="{INK2}" text-anchor="middle">another round only when it is worth its cost</text>')
    o.append("</svg>")
    return "".join(o)


def roadmap():
    items = [  # (name, low, high, needs, group)
        ("Finish the quality-check repairs and switch on the new check", 1, 2, "", "now"),
        ("Fix rounds keep only proven fixes; no charge for discarded work", 2, 3, "D8", "now"),
        ("Three validation builds: a small site, a large site, five new sites", 1, 2, "D3", "p1"),
        ("Per-site checkout: charge the size price when the build passes", 3, 5, "D1, D2", "p1"),
        ("Cheaper page building, if its follow-up test passes", 1, 2, "D9", "p2"),
        ("Desktop app update with all the check repairs", 1, 1, "D10", "p2"),
    ]
    label_w, row_h = 320, 34
    plot_w = W - label_w - 10
    total_hi = sum(i[2] for i in items)
    scale = plot_w / (total_hi + 4)
    h = row_h * len(items) + 40
    col = {"now": BRAND, "p1": S1, "p2": S3}
    o = [f'<svg viewBox="0 0 {W} {h}" width="100%" role="img" aria-label="build order">']
    for d in range(0, total_hi + 1, 5):
        x = label_w + d * scale
        o.append(f'<line x1="{x:.1f}" y1="4" x2="{x:.1f}" y2="{h-30}" stroke="{LINE}" stroke-width="1"/>')
        o.append(f'<text x="{x:.1f}" y="{h-16}" font-size="9.5" fill="{INK3}" text-anchor="middle">{d}</text>')
    o.append(f'<text x="{label_w}" y="{h-3}" font-size="9.4" fill="{INK3}">developer-days (light part = the high end of each estimate)</text>')
    start = 0
    for i, (name, lo, hi, dep, g) in enumerate(items):
        y = 6 + i * row_h
        words, lines, cur = name.split(), [], ""
        for w_ in words:
            if len(cur) + len(w_) + 1 > 50:
                lines.append(cur); cur = w_
            else:
                cur = (cur + " " + w_).strip()
        lines.append(cur)
        for j, ln in enumerate(lines[:2]):
            o.append(f'<text x="0" y="{y+11+j*12}" font-size="10.1" font-weight="{"600" if j == 0 else "500"}" fill="{INK}">{E(ln)}</text>')
        x0 = label_w + start * scale
        o.append(f'<rect x="{x0+1:.1f}" y="{y+3}" width="{hi*scale-2:.1f}" height="14" rx="4" fill="{col[g]}" opacity="0.28"/>')
        o.append(f'<rect x="{x0+1:.1f}" y="{y+3}" width="{max(3, lo*scale-2):.1f}" height="14" rx="4" fill="{col[g]}"/>')
        tag = f"{lo}–{hi} d" if lo != hi else f"{lo} d"
        tag += f" · needs {dep}" if dep else ""
        o.append(f'<text x="{x0+hi*scale+5:.1f}" y="{y+14}" font-size="9.4" fill="{INK2}">{E(tag)}</text>')
        start += lo
    o.append("</svg>")
    return "".join(o), sum(i[1] for i in items), total_hi


ICON = {
    "yes": f'<svg viewBox="0 0 20 20" width="18" height="18"><circle cx="10" cy="10" r="9" fill="{GOOD}"/><path d="M5.5 10.2l3 3 6-6.4" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    "warn": f'<svg viewBox="0 0 20 20" width="18" height="18"><path d="M10 1.8l8.6 15.4H1.4z" fill="{WARN}"/><path d="M10 7.2v4.6" stroke="{INK}" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="14.6" r="1.2" fill="{INK}"/></svg>',
    "no": f'<svg viewBox="0 0 20 20" width="18" height="18"><circle cx="10" cy="10" r="9" fill="{BAD}"/><path d="M6.6 6.6l6.8 6.8M13.4 6.6l-6.8 6.8" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
}

VERDICTS = [
    ("yes", "The cost cuts work", "A 10-page site now costs $7.80 of AI instead of $19.49, and it scores higher. A 7-page site cost $2.11 in total and reached a 98.4% match."),
    ("yes", "Our cost meter matches the real AI bill", "Checked line by line against the AI provider's own bill. After three fixes it is within about 1–3%."),
    ("yes", "The quality check is truer", "It leaves out pages it cannot judge, the click test reads 10 of 11 pages again, and a new picture compare catches colour and font mistakes that a text compare scored as perfect."),
    ("warn", "Page building 6 times cheaper: close, not ready", "A faster AI model built a whole site for $0.63 with the same overall score, but one page type showed the wrong product. We fix the page instructions, then test it again (D9)."),
    ("warn", "A price proposal is ready; the evidence is still thin", "$99 / $199 / $349 per site. It rests on three test sites. Three more builds (at most $47 of AI) make it solid."),
    ("no", "The most expensive AI model did not help fix rounds", "It cost the most and changed nothing. It is out of automatic fixing now; a second try uses the standard model."),
]

DECISIONS = [
    ("Prices (needed now)", [
        ("D1", "How customers pay", ["One price per site, by its size (kinds of page), plus prepaid packs that pay it", "Credits at a higher markup, no price before the build", "A monthly subscription"],
         0, "At today's \"AI cost × 2\" credits a medium site brings in $9–22 and loses money once re-runs are free. A price per site is what customers compare with."),
        ("D2", "The three prices", ["Small $99 · Medium $199 · Large $349", "Premium: $149 · $299 · $499", "Entry: $49 · $99 · $179"],
         0, "Margins 79–91% after AI, card fees, re-runs, refunds, free trials and the server. A free price test (show the prices to 5–10 buyers) can check demand."),
        ("D3", "Validation budget", ["Three key builds: a small site, a large site, five new sites (at most $47 of AI)", "All 11 tests (at most $64)", "Publish now and learn from customers"],
         0, "No small site has been built yet, and no large site with today's setup. Run them after the check repairs are settled, and take at least 3 of the 5 new sites from outside."),
        ("D4", "When prices go on the website", ["Show the prices now; start selling when the per-site checkout is ready", "Only after the three builds and the checkout"],
         0, "AI is only 2–6% of the price, so the test builds can change the limits and the guarantee, not the prices. A price test needs visible prices. Promise no guarantee yet."),
    ]),
    ("Before the first sale", [
        ("D5", "The guarantee (\"free re-run or no charge\")", ["Keep it hidden until 8 of 10 builds pass", "Show it at launch"],
         0, "One free re-run, then the customer keeps the theme and pays, or gets a refund. \"Passed\" means 92% or more and no blocking difference."),
        ("D6", "Free trial for new accounts", ["A free trial by scope: the site plan and a home-page preview, no theme download", "$3 of credit", "$5 of credit, as planned"],
         0, "Credit can pay for a whole site: one test built a full 7-page site for $0.63 of AI. A trial by scope can't."),
        ("D7", "Spending limits", ["AI limit per build $8 / $15 / $25 by size; about $350 a month in total", "Keep today's limits and raise them by hand"],
         0, "Today's per-build limit stops a 10-page build before it finishes ($5 against the $7.80 it needed), and the monthly limit is about 20 builds. The AI provider's own limit must go above $350 too."),
        ("D8", "Work the app throws away", ["Don't charge fix rounds the app removes; give back $3.81 of credits over-charged on early test builds", "Charge what the meter says"],
         0, "A customer in one test's place would have paid $4 of credits for two rounds that were later removed. The $3.81 is an old meter error."),
    ]),
    ("Larger sites, tests and releases", [
        ("D11", "Sites above 20 kinds of page", ["A quote above 20 kinds of page or 25 products, until a build that large has passed", "$15 for each extra kind, up to 40"],
         0, "The largest finished build has 10 kinds of page and 10 products. An extra kind of page costs us about $0.45–0.75 of AI."),
        ("D9", "Next test of the cheaper page model", ["Fix the page instructions first (free), then run the page test again (at most $1.00 of AI)", "One fix round on the old test build (at most $0.60)", "Wait"],
         0, "The product-page bug is an instructions gap that can hit any model. Low priority: cheaper pages add about 1 point of margin."),
        ("D10", "Desktop app update", ["Release it after the check tests pass", "Wait"],
         0, "Desktop builds don't have the check repairs yet."),
    ]),
    ("Other open items", [
        ("D12", "Public Shopify app listing", ["Ask Shopify first; don't apply yet", "Apply now", "Stay with the current store connection"],
         0, "A listed app must charge through Shopify's own billing, and writing themes needs an exemption from Shopify. The store connection has been optional since 28 November. Decide before the checkout is built."),
        ("D13", "New app and landing page design", ["Pick one of the 5 app concepts and review landing page v2", "Keep the current design for launch"],
         1, "Both are ready to look at; neither blocks the price work."),
        ("D14", "A support email for customers", ["Create one before the first sale", "Discuss"],
         0, "Settings says support adds credits and answers questions; it needs a real address."),
    ]),
]

SIGN = '<span class="cb"></span>Agree with suggested <span class="cb"></span>Choose another <span class="cb"></span>Discuss'


def decision_card(d):
    code, q, opts, pick, why = d
    chips = []
    for i, o in enumerate(opts):
        on = i == pick
        chips.append(f'<div class="opt{" on" if on else ""}"><span class="dot"></span><span>{E(o)}{"<b> · suggested</b>" if on else ""}</span></div>')
    return f'''<div class="dcard"><div class="dhead"><span class="dcode">{code}</span><span class="dq">{E(q)}</span></div>
      <div class="opts">{"".join(chips)}</div><p class="why">{E(why)}</p><div class="sign">{SIGN}</div></div>'''


TIERS = [("Small", "up to 5 kinds of page", 99, 84, 79, 8), ("Medium", "6 to 12 kinds of page", 199, 89, 84, 15), ("Large", "13 to 20 kinds of page", 349, 91, 87, 25)]


def tier_cards():
    out = []
    for name, size, price, m_usual, m_high, cap in TIERS:
        bar = lambda m, c: f'<div class="mbar"><span style="width:{m}%;background:{c}"></span></div>'
        out.append(f'''<div class="tier{" mid" if name == "Medium" else ""}"><div class="tn">{name}</div><div class="ts">{size}</div>
          <div class="tp">${price}<small> per site</small></div>
          <div class="tm"><span>Margin, usual build</span><b>{m_usual}%</b></div>{bar(m_usual, BRAND)}
          <div class="tm"><span>Margin, expensive build</span><b>{m_high}%</b></div>{bar(m_high, S1)}
          <div class="tc2">AI limit per build ${cap}</div></div>''')
    return "".join(out)


rm_svg, rm_lo, rm_hi = roadmap()
font_b64 = base64.b64encode(pathlib.Path(FONT).read_bytes()).decode()
verdict_html = "".join(f'<div class="verdict"><div class="vi">{ICON[k]}</div><div><div class="vt">{E(t)}</div><div class="vs">{E(s)}</div></div></div>' for k, t, s in VERDICTS)
dec_html = ""
for group, items in DECISIONS:
    dec_html += f'<div class="dblock"><h3 class="dgroup">{E(group)}</h3><div class="dgrid">' + "".join(decision_card(d) for d in items) + "</div></div>"

build_rows = [("10-page site, before", 19.49, "stopped at its budget, 74% match"), ("10-page site, now", 7.80, "91% match; the true score is higher (page 3)"),
              ("7-page site, now", 2.11, "98.4% match after one fix round"), ("7-page site, cheaper page model", 0.63, "test build: 90.5% before fixes; one bug to fix")]
fix_rows = [("Before: most expensive round", 10.05, "one long AI session"), ("Before: cheapest round", 1.61, ""),
            ("Now: most expensive round", 0.66, "short steps, by page type"), ("Now: cheapest round", 0.12, "")]
market_rows = [("Agency", 3000, "from $3,000; weeks"), ("Freelancer, high end", 2000, "1 to 3 weeks"), ("Freelancer, low end", 200, ""),
               ("Manasites Large", 349, "hours, not weeks"), ("Manasites Small", 99, "")]

CSS = f"""
@font-face {{ font-family: 'Inter'; src: url(data:font/woff2;base64,{font_b64}) format('woff2'); font-weight: 100 900; }}
@page {{ size: A4; margin: 13mm 14mm 16mm; }}
* {{ box-sizing: border-box; }}
html {{ -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
body {{ margin: 0; font-family: 'Inter', 'Segoe UI', Arial, sans-serif; color: {INK}; font-size: 9.6pt; line-height: 1.45; }}
.page {{ break-after: page; }}
.page:last-child {{ break-after: auto; }}
.kicker {{ font-size: 8.2pt; font-weight: 650; letter-spacing: .07em; text-transform: uppercase; color: {BRAND}; }}
h1 {{ font-size: 24pt; line-height: 1.1; letter-spacing: -.025em; margin: 2.5mm 0 2mm; font-weight: 720; max-width: 170mm; }}
.sub {{ font-size: 10.4pt; color: {INK2}; max-width: 165mm; margin: 0 0 5.5mm; }}
h2 {{ font-size: 15pt; letter-spacing: -.015em; line-height: 1.2; margin: 0 0 1.5mm; font-weight: 690; }}
.lede {{ color: {INK2}; margin: 0 0 4mm; max-width: 172mm; }}
h3 {{ font-size: 10.8pt; margin: 4.5mm 0 2mm; font-weight: 660; }}
.stats {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; margin: 0 0 5.5mm; }}
.stat {{ background: {FILL}; border-radius: 3mm; padding: 3.5mm 4mm; }}
.stat.main {{ background: {BRAND}; color: #fff; }}
.stat .v {{ font-size: 19pt; font-weight: 720; letter-spacing: -.02em; line-height: 1.05; }}
.stat .l {{ font-size: 8.5pt; margin-top: 1.5mm; color: {INK2}; line-height: 1.35; }}
.stat.main .l {{ color: #E0E2FF; }}
.verdicts {{ display: grid; grid-template-columns: 1fr 1fr; gap: 2mm 5mm; }}
.verdict {{ display: flex; gap: 2.5mm; padding: 2.8mm 0; border-top: 1px solid {LINE}; }}
.vi {{ flex: none; padding-top: .3mm; }}
.vt {{ font-weight: 650; font-size: 10pt; line-height: 1.3; }}
.vs {{ color: {INK2}; font-size: 8.7pt; margin-top: .8mm; }}
.next {{ margin-top: 5mm; background: {BRAND_SOFT}; border-radius: 3mm; padding: 4mm 5mm; }}
.next h3 {{ margin: 0 0 2mm; }}
.next ol {{ margin: 0; padding-left: 5mm; }}
.next li {{ margin: 0 0 1mm; }}
.card {{ border: 1px solid {LINE}; border-radius: 3mm; padding: 4mm 4.5mm 3mm; margin: 0 0 4mm; break-inside: avoid; }}
.card .ct {{ font-weight: 660; font-size: 10.4pt; margin-bottom: .6mm; }}
.card .cs {{ color: {INK3}; font-size: 8.6pt; margin-bottom: 2.5mm; }}
.legend {{ display: flex; gap: 5mm; font-size: 8.6pt; color: {INK2}; margin-top: 1mm; flex-wrap: wrap; }}
.legend i {{ display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 1.5mm; vertical-align: -1px; }}
.facts {{ display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 3mm; }}
.fact {{ border-top: 2px solid {BRAND}; padding-top: 2mm; font-size: 8.7pt; color: {INK2}; }}
.fact b {{ display: block; color: {INK}; font-size: 9.6pt; margin-bottom: .6mm; }}
.fact .big {{ display: block; font-size: 15pt; font-weight: 720; color: {BRAND}; letter-spacing: -.02em; margin: .5mm 0; }}
.proof {{ display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; margin-top: 2mm; }}
.proof figure {{ margin: 0; }}
.proof img {{ width: 100%; border-radius: 2mm; border: 1px solid {LINE}; display: block; }}
.proof figcaption {{ font-size: 8.3pt; color: {INK2}; margin-top: 1.2mm; }}
.proof figcaption b {{ color: {INK}; }}
.risk {{ display: flex; gap: 2.5mm; padding: 2.4mm 0; border-top: 1px solid {LINE}; font-size: 8.8pt; color: {INK2}; }}
.risk svg, .vi svg {{ flex: none; width: 18px; height: 18px; }}
.dblock {{ break-inside: avoid; }}
.spent {{ display: grid; grid-template-columns: 1.3fr 1fr 1fr 1fr; gap: 3mm; margin-top: 2mm; }}
.risk b {{ color: {INK}; }}
.tiers {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; margin-bottom: 4mm; }}
.tier {{ border: 1px solid {LINE}; border-radius: 3mm; padding: 3.5mm 4mm; }}
.tier.mid {{ border: 1.6px solid {BRAND}; }}
.tn {{ font-weight: 700; font-size: 11pt; }}
.ts {{ font-size: 8.4pt; color: {INK3}; }}
.tp {{ font-size: 22pt; font-weight: 740; letter-spacing: -.02em; color: {BRAND}; margin: 1.5mm 0 2mm; }}
.tp small {{ font-size: 8.4pt; font-weight: 500; color: {INK3}; letter-spacing: 0; }}
.tm {{ display: flex; justify-content: space-between; font-size: 8.4pt; color: {INK2}; margin-top: 1.4mm; }}
.tm b {{ color: {INK}; }}
.mbar {{ height: 5px; background: {FILL}; border-radius: 3px; margin-top: .8mm; overflow: hidden; }}
.mbar span {{ display: block; height: 100%; border-radius: 3px; }}
.tc2 {{ font-size: 8.4pt; color: {INK3}; margin-top: 2.2mm; border-top: 1px dashed {LINE}; padding-top: 1.5mm; }}
.tests {{ width: 100%; border-collapse: collapse; font-size: 8.8pt; }}
.tests th {{ text-align: left; font-weight: 650; color: {INK3}; font-size: 8pt; border-bottom: 1px solid {LINE}; padding: 1.2mm 1mm; }}
.tests td {{ border-bottom: 1px solid {LINE}; padding: 1.6mm 1mm; vertical-align: top; }}
.tests td.n {{ white-space: nowrap; font-weight: 650; }}
.dgroup {{ margin: 3.5mm 0 2.2mm; color: {BRAND}; }}
.dgrid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; }}
.dcard {{ border: 1px solid {LINE}; border-radius: 3mm; padding: 3mm 3.5mm 2.6mm; break-inside: avoid; }}
.dhead {{ display: flex; gap: 2mm; align-items: baseline; margin-bottom: 2mm; }}
.dcode {{ flex: none; font-size: 7.8pt; font-weight: 700; color: #fff; background: {BRAND}; border-radius: 1.2mm; padding: .4mm 1.6mm; }}
.dq {{ font-weight: 660; font-size: 9.9pt; line-height: 1.3; }}
.opts {{ display: flex; flex-direction: column; gap: 1.1mm; margin-bottom: 1.8mm; }}
.opt {{ font-size: 8.6pt; color: {INK2}; display: flex; gap: 1.8mm; align-items: baseline; line-height: 1.35; }}
.opt .dot {{ flex: none; width: 7px; height: 7px; border-radius: 50%; border: 1.4px solid {INK3}; transform: translateY(-.2mm); }}
.opt.on {{ color: {INK}; font-weight: 600; }}
.opt.on .dot {{ background: {BRAND}; border-color: {BRAND}; }}
.opt b {{ color: {BRAND}; font-weight: 650; }}
.why {{ font-size: 8.1pt; color: {INK3}; margin: 0 0 2mm; line-height: 1.4; }}
.sign {{ font-size: 7.8pt; color: {INK3}; display: flex; gap: 1.5mm; align-items: center; border-top: 1px dashed {LINE}; padding-top: 1.6mm; }}
.cb {{ display: inline-block; width: 8px; height: 8px; border: 1.2px solid {INK3}; border-radius: 1.5px; margin-left: 2mm; }}
.cb:first-child {{ margin-left: 0; }}
.foot {{ font-size: 8pt; color: {INK3}; margin-top: 4mm; }}
"""

HTML = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Manasites Cost, Quality and Pricing Update, 2 December 2026</title><style>{CSS}</style></head><body>

<section class="page">
  <div class="kicker">Manasites · Update for Patrick · 2 December 2026</div>
  <h1>Builds cost 60% less, the quality check sees more, and a price proposal is ready</h1>
  <p class="sub">What the last three days of tests showed, what changed in the app, the proposed prices with the evidence behind them, and the decisions that need you.</p>
  <div class="stats">
    <div class="stat main"><div class="v">$7.80</div><div class="l">AI cost of a 10-page site (was $19.49)</div></div>
    <div class="stat"><div class="v">−80–95%</div><div class="l">cost of each fix round</div></div>
    <div class="stat"><div class="v">98.4%</div><div class="l">match on a 7-page site, for $2.11 in total</div></div>
    <div class="stat"><div class="v">$99–349</div><div class="l">proposed price per site, by size</div></div>
  </div>
  <h2>The short answers</h2>
  <div class="verdicts">{verdict_html}</div>
  <div class="next"><h3>Where to start</h3><ol>
    <li><b>You decide D1–D4</b> (page 6): how customers pay, the three prices, the test budget, and when prices go live.</li>
    <li><b>Three validation builds</b> (at most $47 of AI): a small site, a large site and five new sites. They turn the proposal into firm prices.</li>
    <li><b>The per-site checkout</b> (3–5 days): customers pay the size price when the build passes the check.</li>
  </ol></div>
</section>

<section class="page">
  <h2>What a build costs now</h2>
  <p class="lede">AI cost of real test builds on our own test websites. A build runs in short steps; a fix round fixes what the check found, grouped by page type.</p>
  <div class="card"><div class="ct">AI cost per build</div><div class="cs">Same 10-page furniture site before and after the changes; a 7-page candle shop for the rest.</div>
    {hbar(build_rows, 20, highlight=("10-page site, now", "7-page site, now"))}</div>
  <div class="card"><div class="ct">AI cost per fix round</div><div class="cs">A fix round used to be one long AI session. Now it is a few short steps, one per page type.</div>
    {hbar(fix_rows, 12, highlight=("Now: most expensive round", "Now: cheapest round"))}</div>
  <div class="card"><div class="ct">Where the $7.80 of the 10-page site went</div><div class="cs">Page building is now the largest part. The $1.36 try with the most expensive model is no longer part of automatic fixing.</div>
    {stack_bar([("Setup steps", 0.62, S3), ("Page building", 5.04, S1), ("Fix rounds", 0.78, S4), ("Expensive-model try (removed)", 1.36, NEUTRAL_BAR)], "Total $7.80. Next saving: a cheaper model for page building (page 3).")}
    <div class="legend"><span><i style="background:{S3}"></i>Setup steps $0.62</span><span><i style="background:{S1}"></i>Page building $5.04</span><span><i style="background:{S4}"></i>Fix rounds $0.78</span><span><i style="background:{NEUTRAL_BAR}"></i>Expensive-model try, now removed $1.36</span></div></div>
</section>

<section class="page">
  <h2>How a build runs, and what the check catches now</h2>
  <p class="lede">Every build is checked against the customer's website for free. A fix is kept only when the next check proves it helped.</p>
  <div class="card">{build_flow()}</div>
  <div class="facts">
    <div class="fact"><b>Hidden defects</b><span class="big">2 found</span>a wrong panel colour and missing fonts that the old check scored 100% (picture compare, tested).</div>
    <div class="fact"><b>False findings</b><span class="big">15 → 8</span>on the 10-page site: a page that only shows the home page is now left out.</div>
    <div class="fact"><b>Click test</b><span class="big">1 → 10 of 11</span>pages the click test could open, after a bug fix.</div>
  </div>
  <h3>New: a picture compare catches what a text compare misses</h3>
  <p class="lede">Both examples had identical text, so the old check scored them 100%. The new picture compare flagged them.</p>
  <div class="proof">
    <figure><img src="{img('panel-react.png')}" alt="Website: light panel"><figcaption><b>Website:</b> a light panel with dark text.</figcaption></figure>
    <figure><img src="{img('panel-shopify.png')}" alt="Theme: black panel"><figcaption><b>Shopify theme:</b> a black panel. Now flagged as a colour difference.</figcaption></figure>
    <figure><img src="{img('font-react.png')}" alt="Website: display font"><figcaption><b>Website:</b> an elegant display font.</figcaption></figure>
    <figure><img src="{img('font-shopify.png')}" alt="Theme: fallback font"><figcaption><b>Shopify theme:</b> a plain fallback font; a product name wraps. Fix planned: bring the site's fonts into every theme.</figcaption></figure>
  </div>
  <h3>The cheaper page model (test)</h3>
  <div class="risk">{ICON["warn"]}<div><b>6 times cheaper, same overall score, one real bug.</b> Page building cost $0.14 instead of $0.82, and the whole site $0.63. But the product page showed the same product on every product link, and the FAQ answers were hidden. The cause is a gap in the page instructions that can hit any model: we fix it first, then run the test again (at most $1.00, D9).</div></div>
  <div class="risk">{ICON["no"]}<div><b>An outside low-cost model built good pages but checked its own work so often that a page cost more.</b> Not pursued for now.</div></div>
</section>

<section class="page">
  <h2>The price proposal</h2>
  <p class="lede">One price per site, by its size, with the AI engine included. "Kinds of page" means page templates: all product pages are one kind. Margins are after AI, card fees, free re-runs, refunds, free trials and the server; support time is not counted.</p>
  <div class="tiers">{tier_cards()}</div>
  <div class="card"><div class="ct">What the alternatives cost</div><div class="cs">Converting a site into a Shopify theme by hand. No tool with a public price does this job (prices seen 2 December 2026).</div>
    {hbar(market_rows, 3200, highlight=("Manasites Large", "Manasites Small"))}</div>
  <div class="facts">
    <div class="fact"><b>AI is a small part</b>At these prices the AI costs 2–6% of what the customer pays.</div>
    <div class="fact"><b>Bad-year case</b>With half the builds needing a free re-run and 1 in 4 refunded, margins stay at 73–88%.</div>
    <div class="fact"><b>Above 20 kinds</b>A quote for now, until a build that large has passed (D11).</div>
  </div>
  <h3>What makes the prices firm</h3>
  <table class="tests"><thead><tr><th>Test</th><th>It answers</th><th>AI cost, at most</th></tr></thead><tbody>
    <tr><td class="n">A small site</td><td>The first real cost of a Small build (none built yet)</td><td>$5</td></tr>
    <tr><td class="n">A large site</td><td>Large cost with today's setup</td><td>$12</td></tr>
    <tr><td class="n">Five new sites</td><td>The real pass rate, which decides the guarantee</td><td>$30</td></tr>
    <tr><td class="n">Three free checks</td><td>Re-check of the 10-page build, the cost meter, and the size of 10–20 real sites</td><td>$0</td></tr>
  </tbody></table>
</section>

<section class="page">
  <h2>Order of work</h2>
  <p class="lede">Each step is useful on its own. The codes on the right show which decision a step waits for. About {rm_lo}–{rm_hi} developer-days in all.</p>
  <div class="card">{rm_svg}
    <div class="legend"><span><i style="background:{BRAND}"></i>Now</span><span><i style="background:{S1}"></i>Before the first sale</span><span><i style="background:{S3}"></i>After that</span></div></div>
  <h3>Already done and live</h3>
  <div class="facts">
    <div class="fact"><b>Smarter fix rounds</b>Short steps by page type, spending limits per step, and stop rules before a round that can't pay off.</div>
    <div class="fact"><b>A truer check</b>Fair scoring, a guard against pages it can't read, and the click-test repair.</div>
    <div class="fact"><b>Safer spending</b>An accurate cost meter, and a build that is already running is never stopped by the daily limit.</div>
  </div>
  <h3>AI spent on all these tests</h3>
  <div class="spent">
    <div class="stat main"><div class="v">$11.90</div><div class="l">AI in total, all on our own test sites; no customer credits</div></div>
    <div class="stat"><div class="v">$9.91</div><div class="l">two full test builds (cost cuts)</div></div>
    <div class="stat"><div class="v">$1.36</div><div class="l">outside low-cost model test</div></div>
    <div class="stat"><div class="v">$0.63</div><div class="l">cheaper page model test</div></div>
  </div>
  <p class="foot">The quality checks themselves cost nothing: they run in a browser, without AI.</p>
</section>

<section class="page">
  <h2>Your decisions</h2>
  <p class="lede">Each card shows the options and a suggested default. Tick one box per card.</p>
  {dec_html}
  <p class="foot">All costs are measured AI costs of our own test builds; estimates are marked as such in the full evidence reports.</p>
</section>
</body></html>"""

pathlib.Path(OUT).write_text(HTML, encoding="utf-8")
print("ok", OUT, len(HTML))

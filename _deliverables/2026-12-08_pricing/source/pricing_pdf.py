"""Manasites pricing (8 December 2026): the prices as they stand, why, and the open decisions.
   python pricing_pdf.py <out.html>
   Fonts come from the landing page (site/fonts). No tech stack, vendor or model names: capabilities only.
   Sources: site/index.html (pricing config), _deliverables/2026-12-02_pricing (evidence),
   _deliverables/2026-12-02_decision-review, docs/PROJECT-LOG.md (Dec 2 pricing direction), cloud top-up terms."""
import base64, html, math, pathlib, sys

OUT = sys.argv[1]
ROOT = pathlib.Path(__file__).resolve().parents[3]
FONTS = ROOT / "site" / "fonts"
E = html.escape

INK, INK2, INK3, LINE, FILL, PAPER = "#0c0c0d", "#3d3d42", "#6c6c72", "#e4e4df", "#f5f4ef", "#ffffff"
LIME, LIME_EDGE, LIME_SOFT = "#d9f05b", "#a9c22a", "#f3f9d3"
GREY_BAR, WARN = "#c9c9ce", "#c27a12"
W = 688


def font(name):
    return base64.b64encode((FONTS / name).read_bytes()).decode()


def money(v):
    if v >= 1000:
        return f"${v / 1000:g}k"
    return f"${v:,.0f}"


def range_chart(rows, lo, hi, ticks, log=True, label_w=232, row_h=40, width=W):
    """Horizontal range bars. rows: (label, sub, low, high, tone). tone: brand | grey | warn."""
    plot_w = width - label_w - 70
    h = row_h * len(rows) + 30
    pos = (lambda v: label_w + plot_w * (math.log10(v) - math.log10(lo)) / (math.log10(hi) - math.log10(lo))) if log \
        else (lambda v: label_w + plot_w * (v - lo) / (hi - lo))
    out = [f'<svg viewBox="0 0 {width} {h}" width="100%" role="img" aria-label="price chart">']
    for t in ticks:
        x = pos(t)
        out.append(f'<line x1="{x:.1f}" y1="4" x2="{x:.1f}" y2="{h - 22}" stroke="{LINE}" stroke-width="1"/>')
        out.append(f'<text x="{x:.1f}" y="{h - 8}" font-size="10" fill="{INK3}" text-anchor="middle">{money(t)}</text>')
    for i, (label, sub, a, b, tone) in enumerate(rows):
        y = 6 + i * row_h
        fill = {"brand": INK, "grey": GREY_BAR, "warn": WARN, "lime": LIME}[tone]
        x1, x2 = pos(a), pos(b)
        wbar = max(7, x2 - x1)
        weight = "700" if tone in ("brand", "lime") else "500"
        out.append(f'<text x="0" y="{y + 13}" font-size="11.4" font-weight="{weight}" fill="{INK}">{E(label)}</text>')
        out.append(f'<text x="0" y="{y + 27}" font-size="9.4" fill="{INK3}">{E(sub)}</text>')
        stroke = f' stroke="{LIME_EDGE}" stroke-width="1"' if tone == "lime" else ""
        out.append(f'<rect x="{x1:.1f}" y="{y + 6}" width="{wbar:.1f}" height="16" rx="8" fill="{fill}"{stroke}/>')
        text = money(a) if a == b else f"{money(a)} – {money(b)}"
        out.append(f'<text x="{x1 + wbar + 7:.1f}" y="{y + 18}" font-size="11" font-weight="650" fill="{INK}">{text}</text>')
    out.append("</svg>")
    return "".join(out)


SIGN = '<span class="box"></span>Agree <span class="box"></span>Choose another <span class="box"></span>Discuss'


def decision_card(code, question, options, pick, why, sign=SIGN):
    rows = []
    for i, o in enumerate(options):
        on = i == pick
        rows.append(f'<div class="opt{" on" if on else ""}"><span class="dot"></span><span>{o}{"<b> · suggested</b>" if on else ""}</span></div>')
    return (f'<div class="dcard"><div class="dhead"><span class="dcode">{code}</span><span class="dq">{E(question)}</span></div>'
            f'<div class="opts">{"".join(rows)}</div><p class="why">{why}</p><div class="sign">{sign}</div></div>')


# ── Facts (each from the sources named at the top) ──
DESKTOP = [  # name, monthly, users, yearly line
    ("Solo", 79, "1 user", "or $756 a year (20% off)"),
    ("Studio", 199, "3 users", "or $1,908 a year (20% off)"),
    ("Agency", 499, "10 users", "yearly price not set yet"),
]
WEB = [  # name, size, reviewed price, higher set, AI typical, AI high, margin typical, margin high
    ("Small", "up to 5 kinds of page", 99, 149, 2.33, 5.78, 84, 79),
    ("Medium", "6 to 12 kinds of page", 199, 299, 4.49, 11.13, 89, 84),
    ("Large", "13 to 20 kinds of page", 349, 499, 7.51, 17.24, 91, 87),
]


def desktop_cards():
    out = []
    for name, price, users, yearly in DESKTOP:
        out.append(f'<div class="plan{" mid" if name == "Studio" else ""}"><div class="pn">{name}</div><div class="pu">{users}</div>'
                   f'<div class="pp">${price}<small> a month</small></div><div class="py">{yearly}</div></div>')
    return "".join(out)


def web_cards():
    out = []
    for name, size, price, higher, *_ in WEB:
        out.append(f'<div class="plan{" mid" if name == "Medium" else ""}"><div class="pn">{name}</div><div class="pu">{size}</div>'
                   f'<div class="pp">${price}<small> per site</small></div><div class="py">Higher set: ${higher}</div></div>')
    return "".join(out)


def margin_rows():
    out = []
    for name, size, price, higher, ai_lo, ai_hi, m_lo, m_hi in WEB:
        share = f"{ai_lo / price * 100:.0f}–{ai_hi / price * 100:.0f}%"
        out.append(f'<tr><td class="n">{name}<span>{size}</span></td><td>${ai_lo:.2f} – ${ai_hi:.2f}</td><td>{share}</td><td class="n">${price}</td>'
                   f'<td><div class="mrow"><b>{m_lo}%</b><div class="mbar"><span style="width:{m_lo}%"></span></div></div>'
                   f'<div class="mrow lo"><b>{m_hi}%</b><div class="mbar"><span style="width:{m_hi}%"></span></div></div></td></tr>')
    return "".join(out)


market = range_chart([
    ("Manasites web app", "one-time, per site · ready in hours", 99, 349, "brand"),
    ("Paid Shopify theme", "a ready theme, not your own design", 190, 500, "grey"),
    ("Freelancer, full theme", "1 to 3 weeks of waiting", 1000, 2000, "grey"),
    ("Agency, custom theme", "6 to 10 weeks of waiting", 5000, 30000, "grey"),
], 50, 30000, [50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000], row_h=35)

medium = range_chart([
    ("Today's credit rule", "AI cost × 2: keeps about 13%", 9, 22, "warn"),
    ("Per site, reviewed price", "keeps 84% to 89%", 199, 199, "brand"),
    ("Per site, higher set", "keeps 2 to 4 points more", 299, 299, "lime"),
], 0, 320, [0, 100, 200, 300], log=False, label_w=150, row_h=38, width=430)

allow = [(25, 5, 2), (50, 11, 4), (100, 22, 8)]  # AI allowance → Medium sites typical / expensive (4.49 / 11.13)
allow_rows = "".join(f'<tr><td class="n">${a} of AI</td><td>{t} sites</td><td>{x} sites</td></tr>' for a, t, x in allow)

CARDS = [
    ("P1", "How should the web app charge?", [
        "A price per site (Small, Medium, Large), plus prepaid credit packs",
        "Memberships with a monthly AI allowance: one plan for individuals, one for agencies",
        "Both: a price per site for one-off customers, memberships for repeat customers",
    ], 1, "Your direction of December 2: charge higher for now, with a membership for individuals and an agency plan. It needs the numbers in P2."),
    ("P2", "Membership numbers (fill in)", [
        "Individual plan: $______ a month, AI allowance $______",
        "Agency plan: $______ a month, ______ users, AI allowance $______",
    ], -1, "Rule of thumb: a plan should cost less per site than single sites, but only for people who build every month. The allowance table on page 2 converts dollars of AI to sites.", '<span class="box"></span>Filled in <span class="box"></span>Discuss'),
    ("P3", "If a price per site stays: which set?", [
        "$99 / $199 / $349 (reviewed on December 2)",
        "$149 / $299 / $499 (higher set)",
    ], 1, "Matches your direction to charge higher for now. It keeps 2 to 4 points more margin; nobody can tell demand yet."),
    ("P4", "Desktop plans", [
        "Keep Solo $79, Studio $199, Agency $499 a month; yearly is 20% off (Agency: $4,788 a year)",
        "Change the prices or the users per plan",
    ], 0, "The Agency price must be confirmed before customers can pay for it by card."),
    ("P5", "Free start for new web accounts", [
        "$3 of welcome credit: enough for the plan and the first page",
        "A free trial by scope: the plan and the first page are free, with no credit",
        "$5 of welcome credit, as first planned",
    ], 1, "Free credit can pay for a whole small site. A trial by scope can't. It needs a small change in the app."),
    ("P6", "When do the web prices go on the website?", [
        "Now, with “Start free”; customers pay when card checkout opens",
        "Only after the test builds and the card checkout are ready",
    ], 0, "Safe if the page promises no guarantee. The “free re-run” promise stays hidden until 8 of 10 test builds pass."),
]
dec_html = "".join(decision_card(*c) for c in CARDS)

CSS = f"""
@font-face {{ font-family: 'Archivo'; src: url(data:font/woff2;base64,{font('Archivo-var-latin.woff2')}) format('woff2'); font-weight: 100 900; }}
@font-face {{ font-family: 'Inter'; src: url(data:font/woff2;base64,{font('inter-latin-400-normal.woff2')}) format('woff2'); font-weight: 400; }}
@font-face {{ font-family: 'Inter'; src: url(data:font/woff2;base64,{font('inter-latin-500-normal.woff2')}) format('woff2'); font-weight: 500; }}
@font-face {{ font-family: 'Inter'; src: url(data:font/woff2;base64,{font('inter-latin-600-normal.woff2')}) format('woff2'); font-weight: 600; }}
@font-face {{ font-family: 'Inter'; src: url(data:font/woff2;base64,{font('inter-latin-700-normal.woff2')}) format('woff2'); font-weight: 700; }}
@page {{ size: A4; margin: 13mm 14mm 16mm; }}
* {{ box-sizing: border-box; }}
html {{ -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
body {{ margin: 0; font-family: 'Inter', 'Segoe UI', Arial, sans-serif; color: {INK}; font-size: 9.5pt; line-height: 1.45; }}
svg text {{ font-family: 'Inter', 'Segoe UI', Arial, sans-serif; }}
.page {{ break-after: page; }}
.page:last-child {{ break-after: auto; }}
.brand {{ font-family: 'Archivo'; font-weight: 800; font-size: 15pt; letter-spacing: -.03em; }}
.brand i {{ display: inline-block; width: .27em; height: .27em; margin-left: .1em; border-radius: 50%; background: {INK}; }}
.top {{ display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6mm; }}
.kicker {{ font-size: 8.2pt; font-weight: 600; letter-spacing: .07em; text-transform: uppercase; color: {INK3}; }}
h1, h2, h3 {{ font-family: 'Archivo', 'Inter', sans-serif; }}
h1 {{ font-size: 27pt; line-height: 1.05; letter-spacing: -.035em; margin: 0 0 2.5mm; font-weight: 760; }}
.sub {{ font-size: 10.6pt; color: {INK2}; max-width: 165mm; margin: 0 0 5mm; }}
h2 {{ font-size: 16pt; letter-spacing: -.02em; line-height: 1.2; margin: 0 0 1.5mm; font-weight: 720; }}
h3 {{ font-size: 11.2pt; margin: 5mm 0 2.2mm; font-weight: 700; letter-spacing: -.01em; display: flex; align-items: baseline; gap: 2.5mm; }}
h3 small {{ font-family: 'Inter'; font-size: 8.6pt; font-weight: 500; color: {INK3}; letter-spacing: 0; }}
.lede {{ color: {INK2}; margin: 0 0 4mm; max-width: 172mm; }}
.status {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 2.5mm; margin-bottom: 2mm; }}
.st {{ background: {FILL}; border-radius: 2.5mm; padding: 2.6mm 3.2mm; font-size: 8.6pt; color: {INK2}; }}
.st b {{ display: block; color: {INK}; font-size: 9.2pt; margin-bottom: .4mm; }}
.st .dot {{ display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 1.6mm; vertical-align: .5px; }}
.plans {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }}
.plan {{ border: 1px solid {LINE}; border-radius: 3mm; padding: 3.6mm 4mm 3.2mm; }}
.plan.mid {{ border: 1.6px solid {INK}; }}
.pn {{ font-family: 'Archivo'; font-weight: 760; font-size: 12pt; letter-spacing: -.01em; }}
.pu {{ font-size: 8.5pt; color: {INK3}; }}
.pp {{ font-family: 'Archivo'; font-size: 24pt; font-weight: 780; letter-spacing: -.03em; margin: 2mm 0 1mm; line-height: 1; }}
.pp small {{ font-family: 'Inter'; font-size: 8.5pt; font-weight: 500; color: {INK3}; letter-spacing: 0; }}
.py {{ font-size: 8.5pt; color: {INK2}; border-top: 1px dashed {LINE}; padding-top: 1.6mm; margin-top: 1.6mm; }}
.note {{ font-size: 8.6pt; color: {INK3}; margin: 2mm 0 0; }}
.member {{ display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; margin-top: 3mm; }}
.mem {{ border: 1.4px dashed {LIME_EDGE}; background: {LIME_SOFT}; border-radius: 3mm; padding: 3mm 4mm; font-size: 8.8pt; color: {INK2}; }}
.mem b {{ display: block; color: {INK}; font-size: 10pt; margin-bottom: .5mm; }}
.today {{ margin-top: 5mm; border-radius: 3mm; background: {INK}; color: #e9e9e4; padding: 4mm 5mm; display: grid; grid-template-columns: 1.1fr 1fr; gap: 2mm 7mm; }}
.today h3 {{ color: #fff; margin: 0 0 1mm; grid-column: 1 / -1; }}
.today h3 small {{ color: #a3a3a8; }}
.today ul {{ margin: 0; padding-left: 4mm; font-size: 8.8pt; }}
.today li {{ margin: 0 0 1.1mm; }}
.today li b {{ color: #fff; }}
.stats {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; margin: 1mm 0 3.5mm; }}
.stat {{ background: {FILL}; border-radius: 3mm; padding: 2.8mm 3.6mm; }}
.stat.main {{ background: {LIME}; box-shadow: inset 0 0 0 1px {LIME_EDGE}; }}
.stat .v {{ font-family: 'Archivo'; font-size: 18pt; font-weight: 780; letter-spacing: -.03em; line-height: 1.05; }}
.stat .l {{ font-size: 8.4pt; margin-top: 1.4mm; color: {INK2}; line-height: 1.35; }}
.card {{ border: 1px solid {LINE}; border-radius: 3mm; padding: 3.2mm 4.2mm 2.4mm; margin: 0 0 3mm; break-inside: avoid; }}
.card .ct {{ font-weight: 700; font-size: 10.2pt; margin-bottom: .4mm; }}
.card .cs {{ color: {INK3}; font-size: 8.5pt; margin-bottom: 2mm; }}
.two {{ display: grid; grid-template-columns: 1.35fr 1fr; gap: 3.5mm; }}
table {{ width: 100%; border-collapse: collapse; font-size: 8.7pt; }}
th {{ text-align: left; font-weight: 600; color: {INK3}; font-size: 7.9pt; border-bottom: 1px solid {LINE}; padding: 1.2mm 1.2mm; }}
td {{ border-bottom: 1px solid {LINE}; padding: 1.4mm 1.2mm; vertical-align: middle; }}
td.n {{ font-weight: 650; white-space: nowrap; }}
td.n span {{ display: block; font-weight: 400; font-size: 7.9pt; color: {INK3}; }}
.mrow {{ display: flex; align-items: center; gap: 2mm; }}
.mrow b {{ width: 9mm; font-size: 8.7pt; }}
.mrow.lo b {{ color: {INK3}; font-weight: 600; }}
.mbar {{ flex: 1; height: 5px; background: {FILL}; border-radius: 3px; overflow: hidden; }}
.mbar span {{ display: block; height: 100%; border-radius: 3px; background: {INK}; }}
.mrow.lo .mbar span {{ background: {GREY_BAR}; }}
.legend {{ display: flex; gap: 4mm; font-size: 8pt; color: {INK3}; margin-top: 1.5mm; }}
.legend i {{ display: inline-block; width: 12px; height: 5px; border-radius: 3px; margin-right: 1.4mm; vertical-align: 1px; }}
.honest {{ font-size: 8.5pt; color: {INK2}; background: {FILL}; border-radius: 2.5mm; padding: 2.4mm 3.5mm; margin-top: 2.5mm; }}
.honest b {{ color: {INK}; }}
.dgrid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; }}
.dcard {{ border: 1px solid {LINE}; border-radius: 3mm; padding: 3mm 3.5mm 2.6mm; break-inside: avoid; display: flex; flex-direction: column; }}
.dhead {{ display: flex; gap: 2mm; align-items: baseline; margin-bottom: 2mm; }}
.dcode {{ flex: none; font-size: 7.8pt; font-weight: 700; color: {INK}; background: {LIME}; box-shadow: inset 0 0 0 1px {LIME_EDGE}; border-radius: 1.2mm; padding: .4mm 1.6mm; }}
.dq {{ font-weight: 700; font-size: 9.9pt; line-height: 1.3; }}
.opts {{ display: flex; flex-direction: column; gap: 1.2mm; margin-bottom: 1.8mm; }}
.opt {{ font-size: 8.6pt; color: {INK2}; display: flex; gap: 1.8mm; align-items: baseline; line-height: 1.35; }}
.opt .dot {{ flex: none; width: 7px; height: 7px; border-radius: 50%; border: 1.4px solid {INK3}; transform: translateY(-.2mm); }}
.opt.on {{ color: {INK}; font-weight: 600; }}
.opt.on .dot {{ background: {INK}; border-color: {INK}; }}
.why {{ font-size: 8.2pt; color: {INK3}; margin: 0 0 2mm; line-height: 1.4; }}
.sign {{ margin-top: auto; font-size: 8pt; color: {INK2}; border-top: 1px dashed {LINE}; padding-top: 1.8mm; display: flex; align-items: center; gap: 1.4mm; }}
.sign .box {{ display: inline-block; width: 9px; height: 9px; border: 1.2px solid {INK3}; border-radius: 2px; margin-left: 2mm; }}
.sign .box:first-child {{ margin-left: 0; }}
.foot {{ font-size: 8pt; color: {INK3}; margin-top: 3mm; }}
"""

HTML = f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Manasites Pricing 2026-12-08</title><style>{CSS}</style></head><body>

<section class="page">
  <div class="top"><span class="brand">manasites<i></i></span><span class="kicker">Pricing · 8 December 2026</span></div>
  <h1>Manasites pricing</h1>
  <p class="sub">Two ways to use Manasites. In the <b>web app</b>, Manasites runs the AI engine and the customer pays per site or by plan. The <b>desktop app</b> is for agencies: they pay per user and bring their own AI engine account.</p>
  <div class="status">
    <div class="st"><b><span class="dot" style="background:{INK}"></span>Desktop prices</b>On the website now.</div>
    <div class="st"><b><span class="dot" style="background:{WARN}"></span>Web app prices</b>The website says “prices coming soon”.</div>
    <div class="st"><b><span class="dot" style="background:{GREY_BAR}"></span>Card payments</b>Built and tested; not open to customers yet.</div>
  </div>

  <h3>Desktop app <small>for agencies · monthly · Windows and Mac (beta)</small></h3>
  <div class="plans">{desktop_cards()}</div>
  <p class="note">The customer uses their own AI engine account, so the AI cost is theirs.</p>

  <h3>Web app <small>AI engine included · one-time, per site · proposal</small></h3>
  <div class="plans">{web_cards()}</div>
  <p class="note">A kind of page is one page design, for example home, product, collection or about. More than 20 kinds of page, or a big catalog: we quote first.</p>
  <div class="member">
    <div class="mem"><b>Membership for individuals</b>Your direction of December 2. Price and monthly AI allowance still to set (page 3, P2).</div>
    <div class="mem"><b>Agency plan (web)</b>Your direction of December 2. Price, users and monthly AI allowance still to set (P2).</div>
  </div>

  <div class="today">
    <h3>How the web app charges today <small>live now</small></h3>
    <ul>
      <li><b>Prepaid credits.</b> Credits pay for AI engine work at 2 times its cost.</li>
      <li><b>Welcome credit</b> for each new person, given once.</li>
      <li><b>A build never spends more</b> than its budget or the free credits.</li>
    </ul>
    <ul>
      <li><b>More credit:</b> support adds it on request today. Card top-ups ($10 to $1,000) are tested and open soon.</li>
      <li><b>Credits don’t expire.</b> Unused credits can be refunded within 14 days.</li>
    </ul>
  </div>
</section>

<section class="page">
  <h2>Why these prices</h2>
  <p class="lede">The price follows what the work is worth to the customer. Our AI cost is small, so there is room for support and second tries.</p>
  <div class="stats">
    <div class="stat main"><div class="v">$2 – $8</div><div class="l">AI cost of one build today (measured)</div></div>
    <div class="stat"><div class="v">2 – 6%</div><div class="l">of the web price goes to AI</div></div>
    <div class="stat"><div class="v">79 – 91%</div><div class="l">margin after all costs</div></div>
    <div class="stat"><div class="v">Hours</div><div class="l">per build, not weeks</div></div>
  </div>

  <div class="card"><div class="ct">Where the web price sits</div><div class="cs">What a merchant pays today for a theme. Log scale: each line is about 2 to 2.5 times the last.</div>{market}</div>

  <div class="two">
    <div class="card"><div class="ct">What one Medium site brings in</div><div class="cs">Today’s credit rule earns too little. That is why the web app needs a price per site or a plan.</div>{medium}</div>
    <div class="card"><div class="ct">AI allowance helper (for P2)</div><div class="cs">Medium sites a monthly AI allowance pays for. Usual build $4.49, expensive $11.13.</div>
      <table><thead><tr><th>Allowance</th><th>Usual builds</th><th>Expensive builds</th></tr></thead><tbody>{allow_rows}</tbody></table>
      <p class="note">Small sites use about half; Large sites about 1.7 times.</p></div>
  </div>

  <div class="card"><div class="ct">The numbers per size (reviewed price set)</div>
    <table><thead><tr><th>Size</th><th>AI cost, usual – expensive</th><th>AI share</th><th>Price</th><th>Margin after all costs</th></tr></thead><tbody>{margin_rows()}</tbody></table>
    <div class="legend"><span><i style="background:{INK}"></i>Usual build</span><span><i style="background:{GREY_BAR}"></i>Expensive build</span></div>
  <p class="honest"><b>How sure is this?</b> The costs come from 3 test sites. No Small site and no Large site was built yet with today’s setup. Three test builds (about $47 of AI at most) make the numbers firm.</p>
  </div>
</section>

<section class="page">
  <h2>Your decisions</h2>
  <p class="lede">Each card shows the options and a suggested default. Tick one box per card. P2 needs numbers from you.</p>
  <div class="dgrid">{dec_html}</div>
  <p class="foot">Prices in US dollars; taxes may apply. AI costs are measured on our own test builds; margins are estimates from those costs.</p>
</section>
</body></html>"""

pathlib.Path(OUT).write_text(HTML, encoding="utf-8")
print("ok", OUT, len(HTML))

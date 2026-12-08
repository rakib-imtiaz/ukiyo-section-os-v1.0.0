"""Manasites update for Patrick (5 December 2026): the old hand-steered way vs the Manasites app.
   python visual_report.py <out.html> <font.woff2>
   Reads data.json (test results) and img/ (screenshots) next to this file.
   Same visual pattern as the 2 December report. No tech stack, AI vendor or model names."""
import base64, html, io, json, pathlib, sys
from PIL import Image

OUT, FONT = sys.argv[1:3]
HERE = pathlib.Path(__file__).parent
DATA = json.loads((HERE / "data.json").read_text(encoding="utf-8"))
E = html.escape

BRAND, BRAND_SOFT, ACCENT = "#3730A3", "#ECEBFB", "#C7D2FE"
INK, INK2, INK3, LINE, FILL = "#151827", "#3F4356", "#6B6F82", "#DCDDE5", "#F4F4F8"
NEUTRAL_BAR = "#B9BBC8"
S1, S2, S3, S4 = "#2a78d6", "#eb6834", "#1baf7a", "#eda100"
GOOD, WARN, BAD = "#0ca30c", "#fab219", "#d03b3b"
W = 688


def money(v):
    return f"${v:,.0f}" if v >= 100 or v == 0 or float(v).is_integer() else f"${v:,.2f}"


def millions(v):
    return f"{v:,.0f}M" if v >= 10 else f"{v:,.1f}M"


def pct(v):
    return "–" if v is None else f"{v * 100:.1f}%"


def img(name, width=760, crop_h=None):
    """A proof picture: optional top crop (in source pixels), shrunk and stored as JPEG in the page."""
    pic = Image.open(HERE / "img" / name).convert("RGB")
    if crop_h and pic.height > crop_h:
        pic = pic.crop((0, 0, pic.width, crop_h))
    if pic.width > width:
        pic = pic.resize((width, round(pic.height * width / pic.width)))
    buf = io.BytesIO()
    pic.save(buf, "JPEG", quality=80)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def hbar(rows, vmax, label_w=250, row_h=32, highlight=(), ticks=4, fmt=money):
    plot_w = W - label_w - 80
    h = row_h * len(rows) + 30
    out = [f'<svg viewBox="0 0 {W} {h}" width="100%" role="img" aria-label="bar chart">']
    for q in range(ticks + 1):
        x = label_w + plot_w * q / ticks
        out.append(f'<line x1="{x:.1f}" y1="6" x2="{x:.1f}" y2="{h-22}" stroke="{LINE}" stroke-width="1"/>')
        out.append(f'<text x="{x:.1f}" y="{h-8}" font-size="10" fill="{INK3}" text-anchor="middle">{fmt(vmax*q/ticks)}</text>')
    for i, (label, v, sub) in enumerate(rows):
        y = 8 + i * row_h
        bw = max(4, plot_w * v / vmax)
        on = label in highlight
        col = BRAND if on else NEUTRAL_BAR
        out.append(f'<text x="0" y="{y+12}" font-size="11.3" font-weight="{"650" if on else "500"}" fill="{INK}">{E(label)}</text>')
        if sub:
            out.append(f'<text x="0" y="{y+25}" font-size="9.4" fill="{INK3}">{E(sub)}</text>')
        out.append(f'<rect x="{label_w}" y="{y+4}" width="{bw:.1f}" height="18" rx="4" fill="{col}"/>')
        out.append(f'<text x="{label_w+bw+6:.1f}" y="{y+17}" font-size="11.3" font-weight="650" fill="{INK}">{fmt(v)}</text>')
    out.append("</svg>")
    return "".join(out)


def pair_bars(rows, names, colors):
    """Grouped bars (0–100%), one group per metric, one bar per build."""
    label_w, group_h, bar_h = 170, 50, 15
    plot_w = W - label_w - 60
    h = group_h * len(rows) + 28
    out = [f'<svg viewBox="0 0 {W} {h}" width="100%" role="img" aria-label="score comparison">']
    for q in range(5):
        x = label_w + plot_w * q / 4
        out.append(f'<line x1="{x:.1f}" y1="4" x2="{x:.1f}" y2="{h-22}" stroke="{LINE}" stroke-width="1"/>')
        out.append(f'<text x="{x:.1f}" y="{h-8}" font-size="10" fill="{INK3}" text-anchor="middle">{q * 25}%</text>')
    for i, (label, sub, values) in enumerate(rows):
        y = 6 + i * group_h
        out.append(f'<text x="0" y="{y+14}" font-size="11.3" font-weight="650" fill="{INK}">{E(label)}</text>')
        if sub:
            out.append(f'<text x="0" y="{y+27}" font-size="9.2" fill="{INK3}">{E(sub)}</text>')
        for j, v in enumerate(values):
            by = y + 2 + j * (bar_h + 3)
            if v is None:
                out.append(f'<text x="{label_w+4}" y="{by+12}" font-size="10" fill="{INK3}">not measured</text>')
                continue
            bw = max(3, plot_w * v)
            out.append(f'<rect x="{label_w}" y="{by}" width="{bw:.1f}" height="{bar_h}" rx="3" fill="{colors[j]}"/>')
            out.append(f'<text x="{label_w+bw+5:.1f}" y="{by+12}" font-size="10.5" font-weight="650" fill="{INK}">{pct(v)}</text>')
    out.append("</svg>")
    return "".join(out)


def box(x, y, w, h, title, sub="", tone="plain"):
    fills = {"plain": ("#FFFFFF", LINE), "brand": (BRAND_SOFT, BRAND), "warn": ("#FFF6E5", "#E3A92B"), "dark": (BRAND, BRAND), "grey": (FILL, NEUTRAL_BAR)}
    f, s = fills[tone]
    tc = "#FFFFFF" if tone == "dark" else INK
    sc = "#E0E2FF" if tone == "dark" else INK2
    o = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{f}" stroke="{s}" stroke-width="1.3"/>']
    o.append(f'<text x="{x+10}" y="{y+19}" font-size="11" font-weight="650" fill="{tc}">{E(title)}</text>')
    for i, line in enumerate(sub.split("\n") if sub else []):
        o.append(f'<text x="{x+10}" y="{y+34+i*12.5}" font-size="9.4" fill="{sc}">{E(line)}</text>')
    return "".join(o)


def _mk(i, c):
    return f'<marker id="{i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>'


DEFS = '<defs>' + _mk("ah", INK3) + '</defs>'


def arrow(x1, y1, x2, y2):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{INK3}" stroke-width="1.6" marker-end="url(#ah)"/>'


def ways_flow():
    """Two rows: the old way (one session that keeps growing) and the app (short fresh steps)."""
    o = [f'<svg viewBox="0 0 {W} 236" width="100%" role="img" aria-label="old way and app compared">', DEFS]
    o.append(f'<text x="0" y="14" font-size="10.5" font-weight="700" fill="{INK3}">THE OLD WAY · one long AI session, a developer steering</text>')
    widths = [110, 140, 170, 200]
    x = 0
    labels = [("Step 1", "reads the brief"), ("Step 20", "re-reads steps 1–19"), ("Step 200", "re-reads steps 1–199"), ("Step 1,100", "re-reads everything again")]
    for i, (t, s) in enumerate(labels):
        w = widths[i] * 0.78
        o.append(box(x, 24, w, 52, t, s, "grey" if i < 3 else "warn"))
        if i < 3:
            o.append(arrow(x + w + 2, 50, x + w + 22, 50))
        x += w + 26
    o.append(f'<text x="0" y="96" font-size="9.6" fill="{INK2}">Every step sends the whole history again, so each step gets bigger and slower. Checks are made by AI looking at screenshots.</text>')
    o.append(f'<text x="0" y="130" font-size="10.5" font-weight="700" fill="{BRAND}">THE MANASITES APP · short steps, each one starts small, nobody steering</text>')
    steps = [("Plan", "list pages"), ("Header + footer", "once"), ("Pages", "one short step each"), ("Free check", "browser, no AI"), ("Short fixes", "only what failed")]
    bw, gap = 116, 27
    for i, (t, s) in enumerate(steps):
        bx = i * (bw + gap)
        o.append(box(bx, 140, bw, 52, t, s, "dark" if i == 3 else "brand"))
        if i < len(steps) - 1:
            o.append(arrow(bx + bw + 2, 166, bx + bw + gap - 3, 166))
    o.append(f'<text x="0" y="212" font-size="9.6" fill="{INK2}">Each step gets only what it needs. The check runs in a browser with scripts, so it costs nothing.</text>')
    o.append(f'<text x="0" y="228" font-size="9.6" fill="{INK2}">A fix round runs only when the check found something, and it stops when another round can\'t pay off.</text>')
    o.append("</svg>")
    return "".join(o)


ICON = {
    "yes": f'<svg viewBox="0 0 20 20" width="18" height="18"><circle cx="10" cy="10" r="9" fill="{GOOD}"/><path d="M5.5 10.2l3 3 6-6.4" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    "warn": f'<svg viewBox="0 0 20 20" width="18" height="18"><path d="M10 1.8l8.6 15.4H1.4z" fill="{WARN}"/><path d="M10 7.2v4.6" stroke="{INK}" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="14.6" r="1.2" fill="{INK}"/></svg>',
    "no": f'<svg viewBox="0 0 20 20" width="18" height="18"><circle cx="10" cy="10" r="9" fill="{BAD}"/><path d="M6.6 6.6l6.8 6.8M13.4 6.6l-6.8 6.8" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
    "wait": f'<svg viewBox="0 0 20 20" width="18" height="18"><circle cx="10" cy="10" r="9" fill="{NEUTRAL_BAR}"/><path d="M10 5v5.4l3.4 2" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
}

SIGN = '<span class="cb"></span>Agree with suggested <span class="cb"></span>Choose another <span class="cb"></span>Discuss'


def decision_card(d):
    code, q, opts, pick, why = d
    chips = []
    for i, o in enumerate(opts):
        on = i == pick
        chips.append(f'<div class="opt{" on" if on else ""}"><span class="dot"></span><span>{E(o)}{"<b> · suggested</b>" if on else ""}</span></div>')
    return f'''<div class="dcard"><div class="dhead"><span class="dcode">{code}</span><span class="dq">{E(q)}</span></div>
      <div class="opts">{"".join(chips)}</div><p class="why">{E(why)}</p><div class="sign">{SIGN}</div></div>'''


# ---------------------------------------------------------------- data
OLD = DATA["old"]
APP = DATA["app"]
A = DATA.get("testA")
B = DATA.get("testB")
times_cost_lo = OLD["usd_today"] / APP["usd"]
times_cost_hi = OLD["usd_then"] / APP["usd"]
times_tokens = OLD["tokens_m"] / APP["tokens_m"]

cost_rows = [("Old way, prices in September", OLD["usd_then"], "top model everywhere; what that work cost then"),
             ("Old way, today's prices", OLD["usd_today"], "same work, same top model, today's price"),
             ("Old way, standard model", OLD["usd_standard"], "same work if it had used the standard model"),
             ("Manasites app", APP["usd"], f'whole build, {APP["minutes"]} minutes, nobody steering')]
token_rows = [("Old way", OLD["tokens_m"], f'{OLD["calls"]:,} AI calls'), ("Manasites app", APP["tokens_m"], f'{APP["calls"]:,} AI calls')]

T = DATA["tests"]
saving_per_site = T["before_usd"] - APP["usd"]
payback_builds = -(-T["total_usd"] // saving_per_site)  # round up
paid_rows = [("All app test builds together", T["total_usd"], f'{T["builds"]} builds, 28 November – 1 December'),
             ("One old-way pass on one site", OLD["usd_today"], "the September pass above, at today's prices"),
             ("One client site the old way, Sep–Dec", T["old_site_total"], "build updates and client changes, at the prices of the time")]
site_rows = [("Before the tests", T["before_usd"], f'stopped at its budget, {pct(T["before_score"])} match'),
             ("After the tests", APP["usd"], f'finished, {pct(T["after_score"])} match')]

# ---------------------------------------------------------------- profit (proposed per-site prices, 2 December)
TIERS = DATA["tiers"]
MED_PRICE, MED_MARGIN = TIERS[1][2], TIERS[1][3]
med_profit = MED_PRICE * MED_MARGIN
med_other = MED_PRICE * (1 - MED_MARGIN) - APP["usd"]          # card fees, free re-runs, refunds, trials, server
old_profit_today = MED_PRICE - med_other - OLD["usd_today"]
old_profit_then = MED_PRICE - med_other - OLD["usd_then"]
profit_rows = [("Manasites app", med_profit, f'AI ${APP["usd"]:.2f}, nobody steering'),
               ("Old way, today's prices", old_profit_today, f'AI ${OLD["usd_today"]:.0f}, plus {OLD["hours"]}+ hours of a developer'),
               ("Old way, September prices", old_profit_then, f'AI ${OLD["usd_then"]:.0f}, plus {OLD["hours"]}+ hours of a developer')]
sites_per_day = 24 * 60 / APP["minutes"]


def tier_cards():
    out = []
    for name, size, price, margin in TIERS:
        profit = price * margin
        out.append(f'''<div class="tier{" mid" if name == "Medium" else ""}"><div class="tn">{name}</div><div class="ts">{size}</div>
          <div class="tp">${profit:,.0f}<small> profit per site</small></div>
          <div class="mbar"><span style="width:{margin*100:.0f}%;background:{BRAND}"></span></div>
          <div class="tm"><span>Proposed price ${price}</span><b>{margin*100:.0f}% kept</b></div></div>''')
    return "".join(out)


def month_rows():
    rows = []
    for n in (10, 25, 50):
        rows.append(f'<tr><td class="n">{n} Medium sites</td><td>${n*MED_PRICE:,.0f}</td><td>${n*APP["usd"]:,.0f}</td><td><b>${n*med_profit:,.0f}</b></td></tr>')
    return "".join(rows)


WINS = [
    (f"{times_cost_lo:.0f}–{times_cost_hi:.0f}× cheaper", "than the old way, for the same 10-page site"),
    ("−60%", f'AI cost of that site after the tests (${T["before_usd"]:.2f} → ${APP["usd"]:.2f})'),
    (f'{pct(T["before_score"])} → {pct(T["after_score"])}', "match score of the same site: cheaper and better"),
    (pct(T["small_score"]), f'match on a 7-page shop, for ${T["small_usd"]:.2f} of AI in total'),
    ("−80–95%", "cost of each fix round, now short steps by page type"),
    (f'{APP["minutes"]} min', "for a whole site, with nobody at the keyboard"),
    ("$0", "for every quality check: it runs in a browser without AI, and a repeat check is now about 25% faster"),
    ("±0.2 pts", "the same theme gets the same score when checked again: results you can trust"),
    ("84–91%", "of each proposed site price is kept after all costs; AI is only 2–6%"),
    ("Keep or undo", "every fix step now gets a verdict: the base for never charging for a fix that made things worse"),
    ("Safe checks", "the check never touches cart, checkout or forms, so it can run on a live shop"),
    ("3 slots", f"builds can run side by side; one slot can finish up to about {sites_per_day:.0f} sites a day"),
]


def wins_html():
    return "".join(f'<div class="win"><div class="wv">{E(v)}</div><div class="wl">{E(l)}</div></div>' for v, l in WINS)


def roadmap():
    items = [  # (name, low, high, needs, group)
        ("Same-day test result: old way vs app on a second site", 0.5, 0.5, "", "now"),
        ("Plan proposal: individual and agency plans with an AI allowance", 0.5, 1, "P1", "now"),
        ("Validation builds: a small site, a large site, five new sites", 1, 2, "D3", "p1"),
        ("The site's own fonts carried into every theme", 1, 2, "", "p1"),
        ("Fix steps that made a page worse are undone and never charged", 2, 3, "D8", "p1"),
        ("Payments for plans go live", 3, 5, "P1", "p1"),
        ("Desktop app update with all the check repairs", 1, 1, "D10", "p2"),
        ("Cheaper page building, if its re-test passes", 0.5, 1, "D9", "p2"),
    ]
    label_w, row_h = 330, 32
    plot_w = W - label_w - 10
    total_lo = sum(i[1] for i in items)
    total_hi = sum(i[2] for i in items)
    scale = plot_w / (total_lo + 6)
    h = row_h * len(items) + 40
    col = {"now": BRAND, "p1": S1, "p2": S3}
    o = [f'<svg viewBox="0 0 {W} {h}" width="100%" role="img" aria-label="order of work">']
    for d in range(0, int(total_lo + 6) + 1, 2):
        x = label_w + d * scale
        o.append(f'<line x1="{x:.1f}" y1="4" x2="{x:.1f}" y2="{h-30}" stroke="{LINE}" stroke-width="1"/>')
        o.append(f'<text x="{x:.1f}" y="{h-16}" font-size="9.5" fill="{INK3}" text-anchor="middle">{d}</text>')
    o.append(f'<text x="{label_w}" y="{h-3}" font-size="9.4" fill="{INK3}">developer-days, one after the other (light part = the high end of each estimate)</text>')
    start = 0
    for i, (name, lo, hi, dep, g) in enumerate(items):
        y = 6 + i * row_h
        words, lines, cur = name.split(), [], ""
        for w_ in words:
            if len(cur) + len(w_) + 1 > 52:
                lines.append(cur); cur = w_
            else:
                cur = (cur + " " + w_).strip()
        lines.append(cur)
        for j, ln in enumerate(lines[:2]):
            o.append(f'<text x="0" y="{y+11+j*12}" font-size="10.1" font-weight="{"600" if j == 0 else "500"}" fill="{INK}">{E(ln)}</text>')
        x0 = label_w + start * scale
        o.append(f'<rect x="{x0+1:.1f}" y="{y+3}" width="{hi*scale-2:.1f}" height="14" rx="4" fill="{col[g]}" opacity="0.28"/>')
        o.append(f'<rect x="{x0+1:.1f}" y="{y+3}" width="{max(3, lo*scale-2):.1f}" height="14" rx="4" fill="{col[g]}"/>')
        num = lambda v: f"{v:g}"
        tag = f"{num(lo)}–{num(hi)} d" if lo != hi else f"{num(lo)} d"
        tag += f" · needs {dep}" if dep else ""
        o.append(f'<text x="{x0+hi*scale+5:.1f}" y="{y+14}" font-size="9.4" fill="{INK2}">{E(tag)}</text>')
        start += lo
    o.append("</svg>")
    return "".join(o), total_lo, total_hi

VERDICTS = [
    ("yes", "The tests paid off",
     f'All {T["builds"]} app test builds together cost ${T["total_usd"]:.2f} of AI: less than one old-way pass on one site. They cut a 10-page site from ${T["before_usd"]:.2f} to ${APP["usd"]:.2f} while the score went up.'),
    ("yes", "Almost all of the price stays with us",
     f'At the proposed prices, 84–91% of each site price is profit after all costs. On a ${MED_PRICE} Medium site that is about ${med_profit:,.0f}; the old way would leave ${old_profit_then:,.0f}–{old_profit_today:,.0f} and take a developer for hours.'),
    ("yes", f"{times_cost_lo:.0f}–{times_cost_hi:.0f} times cheaper, and nobody at the keyboard",
     f'The same 10-page site: ${APP["usd"]:.2f} of AI and {APP["minutes"]} minutes on its own in the app; ${OLD["usd_today"]:.0f}–{OLD["usd_then"]:.0f} of AI the old way, with a developer steering for about {OLD["hours"]} hours.'),
]
if A:
    VERDICTS.append((A["verdict_icon"], A["verdict_title"], A["verdict_text"]))
else:
    VERDICTS.append(("wait", "Quality: being measured", "Both builds are being scored by the same check, against the same original website."))
if B:
    VERDICTS.append((B["verdict_icon"], B["verdict_title"], B["verdict_text"]))
else:
    VERDICTS.append(("wait", "Next: a clean same-day test", "A 7-page candle shop, built both ways from the same files on our own test store. Results follow in the next update."))
VERDICTS += [
    ("warn", "The old-way numbers come from an update pass",
     "Logs older than 30 days are deleted, so the first old-way build (July) has no record. The September pass moved the site to a newer version and checked every page. It is the closest pair we have; the same-day test closes this gap."),
]

DECISIONS = [
    ("New from this comparison", [
        ("D15", "How we build client sites from now on",
         ["Build in the app first; a developer finishes only what the check flags", "Keep the old hand-steered way for client sites", "Decide after the same-day test"],
         0, "The app uses about 1/8 of the AI and no developer time for the build itself. Hand work still helps with special parts, such as 3D scenes and product configurators."),
        ("D16", "How plans state their AI allowance",
         ["In sites per month (\"about 3 medium sites\"), with a token limit behind it", "In raw tokens", "In dollars of credit"],
         0, f'Customers don\'t think in tokens. One 10-page site used about {APP["tokens_m"]:.0f} million tokens (${APP["usd"]:.2f}) in the app, so a site is a clear unit.'),
    ]),
    ("Still open from 2 December", [
        ("P1", "Plan prices and allowances (individual and agency)",
         ["Draft both plans from the per-site cost above, at the higher prices you asked for", "Wait for the validation builds first"],
         0, "You chose membership plans with an allowance and higher prices. The figures are still open."),
        ("D3", "Validation builds",
         ["A small site, a large site and five new sites (at most $47 of AI)", "Fewer builds", "Learn from customers"],
         0, "They turn the price proposal into firm numbers. The same-day test in this report adds one more data point for free."),
        ("D8", "Work the app throws away",
         ["Don't charge for fix steps the app undoes; give back the $3.81 over-charged on early test builds", "Charge what the meter says"],
         0, "Every fix step already gets a keep-or-undo verdict. This rule turns it into a promise customers can see."),
        ("D9 · D10", "Cheaper page model re-test; desktop update",
         ["Re-test after the page-instruction fix (at most $1); release the desktop update after the check tests pass", "Wait"],
         0, "Both are low priority and do not block pricing."),
    ]),
]

# ---------------------------------------------------------------- quality page parts
if A:
    a_rows = [("Sections present", "is every part of each page there?", [A["app"]["presence"], A["local"]["presence"]]),
              ("Text match", "same words in the same places?", [A["app"]["text"], A["local"]["text"]]),
              ("Clicks work", "menus, tabs, pop-ups do the same?", [A["app"]["interaction"], A["local"]["interaction"]]),
              ("Overall", "the score the app reports", [A["app"]["overall"], A["local"]["overall"]])]
    a_chart = pair_bars(a_rows, ["Manasites app", "Old way"], [BRAND, S4])
    a_notes = "".join(f'<div class="risk">{ICON[k]}<div>{n}</div></div>' for k, n in A["notes"])
    shots = A.get("shots") or []
    shot_html = "".join(f'<figure><img src="{img(f, crop_h=c)}" alt="{E(cap)}"><figcaption><b>{E(t)}</b> {E(cap)}</figcaption></figure>' for f, c, t, cap in shots)
    quality_html = f'''<div class="card"><div class="ct">Same check, same original website, same day</div><div class="cs">{E(A["subtitle"])}</div>
      {a_chart}<div class="legend"><span><i style="background:{BRAND}"></i>Manasites app</span><span><i style="background:{S4}"></i>Old way</span></div></div>
      {a_notes}
      {f'<h3>{E(A["shots_title"])}</h3><div class="shots">{shot_html}</div>' if shots else ''}'''
else:
    quality_html = f'<div class="risk">{ICON["wait"]}<div><b>Being measured.</b> Both builds are being scored now.</div></div>'

if B:
    b_html = f'''<h3>Same-day test: 7-page candle shop</h3>
      <table class="tests"><thead><tr><th></th><th>Old way</th><th>Manasites app</th></tr></thead><tbody>
      {"".join(f"<tr><td class='n'>{E(r[0])}</td><td>{E(r[1])}</td><td>{E(r[2])}</td></tr>" for r in B["rows"])}
      </tbody></table>{"".join(f'<div class="risk">{ICON[k]}<div>{n}</div></div>' for k, n in B.get("notes", []))}'''
else:
    b_html = ''  # the same-day test is named on page 1 and in the roadmap

dec_html = ""
for group, items in DECISIONS:
    dec_html += f'<div class="dblock"><h3 class="dgroup">{E(group)}</h3><div class="dgrid">' + "".join(decision_card(d) for d in items) + "</div></div>"
verdict_html = "".join(f'<div class="verdict"><div class="vi">{ICON[k]}</div><div><div class="vt">{E(t)}</div><div class="vs">{E(s)}</div></div></div>' for k, t, s in VERDICTS)
font_b64 = base64.b64encode(pathlib.Path(FONT).read_bytes()).decode()
quality_stat = (f'<div class="stat"><div class="v">{pct(A["app"]["overall"])}</div><div class="l">app score today; old way {pct(A["local"]["overall"])} on the same check</div></div>'
                if A else '<div class="stat"><div class="v">2 tests</div><div class="l">quality: one scored now, one running</div></div>')

CSS = f"""
@font-face {{ font-family: 'Inter'; src: url(data:font/woff2;base64,{font_b64}) format('woff2'); font-weight: 100 900; }}
@page {{ size: A4; margin: 13mm 14mm 16mm; }}
* {{ box-sizing: border-box; }}
html {{ -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
body {{ margin: 0; font-family: 'Inter', 'Segoe UI', Arial, sans-serif; color: {INK}; font-size: 9.6pt; line-height: 1.45; }}
.page {{ break-after: page; }}
.page:last-child {{ break-after: auto; }}
.kicker {{ font-size: 8.2pt; font-weight: 650; letter-spacing: .07em; text-transform: uppercase; color: {BRAND}; }}
h1 {{ font-size: 23pt; line-height: 1.1; letter-spacing: -.025em; margin: 2.5mm 0 2mm; font-weight: 720; max-width: 172mm; }}
.sub {{ font-size: 10.4pt; color: {INK2}; max-width: 168mm; margin: 0 0 5.5mm; }}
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
.shots {{ display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 3mm; margin-top: 2mm; }}
.shots figure {{ margin: 0; }}
.shots img {{ width: 100%; border-radius: 2mm; border: 1px solid {LINE}; display: block; }}
.shots figcaption {{ font-size: 8.1pt; color: {INK2}; margin-top: 1.2mm; line-height: 1.35; }}
.shots figcaption b {{ color: {INK}; display: block; }}
.risk {{ display: flex; gap: 2.5mm; padding: 2.4mm 0; border-top: 1px solid {LINE}; font-size: 8.8pt; color: {INK2}; }}
.risk svg, .vi svg {{ flex: none; width: 18px; height: 18px; }}
.risk b {{ color: {INK}; }}
.dblock {{ break-inside: avoid; }}
.tests {{ width: 100%; border-collapse: collapse; font-size: 8.8pt; margin-bottom: 2mm; }}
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

TITLE = DATA["title"]
rm_svg, rm_lo, rm_hi = roadmap()
CSS += f"""
.wins {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }}
.win {{ background: {FILL}; border-radius: 3mm; padding: 3.5mm 4mm; border-left: 3px solid {GOOD}; }}
.wv {{ font-size: 16pt; font-weight: 720; letter-spacing: -.02em; color: {BRAND}; line-height: 1.1; }}
.wl {{ font-size: 8.6pt; color: {INK2}; margin-top: 1.2mm; line-height: 1.35; }}
.tiers {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; margin-bottom: 4mm; }}
.tier {{ border: 1px solid {LINE}; border-radius: 3mm; padding: 3.5mm 4mm; }}
.tier.mid {{ border: 1.6px solid {BRAND}; }}
.tn {{ font-weight: 700; font-size: 11pt; }}
.ts {{ font-size: 8.4pt; color: {INK3}; }}
.tp {{ font-size: 21pt; font-weight: 740; letter-spacing: -.02em; color: {BRAND}; margin: 1.5mm 0 2mm; }}
.tp small {{ font-size: 8.4pt; font-weight: 500; color: {INK3}; letter-spacing: 0; }}
.tm {{ display: flex; justify-content: space-between; font-size: 8.4pt; color: {INK2}; margin-top: 1.4mm; }}
.tm b {{ color: {INK}; }}
.mbar {{ height: 6px; background: {FILL}; border-radius: 3px; overflow: hidden; }}
.mbar span {{ display: block; height: 100%; border-radius: 3px; }}
.two {{ display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; }}
"""
HTML = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{E(TITLE)}</title><style>{CSS}</style></head><body>

<section class="page">
  <div class="kicker">Manasites · Update for Patrick · {E(DATA["date_label"])}</div>
  <h1>Our testing paid off: a site now builds on its own for ${APP["usd"]:.2f} of AI, about 1/{times_cost_lo:.0f} of the old way</h1>
  <p class="sub">We put the Manasites app next to the old way of building a theme (one long AI session on a developer's PC, steered by hand), on the same 10-page furniture site. Every number comes from the real AI logs of both builds, priced the same way.</p>
  <div class="stats">
    <div class="stat main"><div class="v">${APP["usd"]:.2f}</div><div class="l">AI cost of a whole 10-page site in the app</div></div>
    <div class="stat"><div class="v">{times_cost_lo:.0f}–{times_cost_hi:.0f}×</div><div class="l">cheaper than the old way, same site</div></div>
    <div class="stat"><div class="v">${med_profit:,.0f}</div><div class="l">profit on a ${MED_PRICE} Medium site (proposed price)</div></div>
    <div class="stat"><div class="v">${T["total_usd"]:.2f}</div><div class="l">AI for all {T["builds"]} test builds: less than one old-way site</div></div>
  </div>
  <h2>The short answers</h2>
  <div class="verdicts">{verdict_html}</div>
  <div class="next"><h3>What's in this report</h3><ol>
    <li><b>Pages 2–4:</b> what we have now, what a site earns, and how the tests paid off.</li>
    <li><b>Pages 5–6:</b> why the old way costs more, and how the quality compares.</li>
    <li><b>Pages 7–8:</b> what's next, with days, and the decisions that need you (D15, D16, P1 first).</li>
  </ol></div>
</section>

<section class="page">
  <h2>What we have now</h2>
  <p class="lede">The results of the last week of testing, all measured on real builds.</p>
  <div class="wins">{wins_html()}</div>
  <div class="next"><h3>In one sentence</h3><p style="margin:0">The app now builds a whole site on its own, checks it for free, fixes only what failed, and costs a few dollars of AI per site, so almost all of the price stays with us.</p></div>
</section>

<section class="page">
  <h2>What a site earns</h2>
  <p class="lede">Profit after all costs: AI, card fees, free re-runs, refunds, free trials and the server (support time not counted). These use the per-site prices proposed on 2 December. You asked for higher prices, so these are the floor.</p>
  <div class="tiers">{tier_cards()}</div>
  <div class="card"><div class="ct">Profit on one ${MED_PRICE} Medium site: the app against the old way</div><div class="cs">Same price, same other costs. Only the AI cost and the developer time change.</div>
    {hbar(profit_rows, 200, label_w=250, highlight=("Manasites app",), fmt=lambda v: f"${v:,.0f}")}</div>
  <div class="two">
    <div class="card"><div class="ct">Time</div><div class="cs">Developer time per site</div>
      <div class="facts" style="grid-template-columns:1fr 1fr">
        <div class="fact"><b>Old way</b><span class="big">{OLD["hours"]}+ hours</span>of a developer steering, for one pass</div>
        <div class="fact"><b>Manasites app</b><span class="big">0 hours</span>of steering: {APP["minutes"]} minutes on its own; up to about {sites_per_day:.0f} sites a day per build slot</div>
      </div></div>
    <div class="card"><div class="ct">An example month</div><div class="cs">Medium sites at the proposed price. An example, not a forecast.</div>
      <table class="tests"><thead><tr><th>Sold</th><th>Price</th><th>AI cost</th><th>Profit</th></tr></thead><tbody>{month_rows()}</tbody></table></div>
  </div>
</section>

<section class="page">
  <h2>The tests paid off</h2>
  <p class="lede">From 28 November to 1 December we ran {T["builds"]} test builds on our own test stores. Each one was used to find out what costs money and what makes a theme match better. This is what that work bought.</p>
  <div class="stats">
    <div class="stat main"><div class="v">${T["total_usd"]:.2f}</div><div class="l">AI for all {T["builds"]} test builds together</div></div>
    <div class="stat"><div class="v">−${saving_per_site:.2f}</div><div class="l">AI saved on every 10-page site from now on</div></div>
    <div class="stat"><div class="v">{payback_builds:.0f} builds</div><div class="l">and the tests have paid for themselves</div></div>
    <div class="stat"><div class="v">{pct(T["before_score"])} → {pct(T["after_score"])}</div><div class="l">match score of the same site, before and after</div></div>
  </div>
  <div class="card"><div class="ct">All our testing cost less than one site built the old way</div><div class="cs">AI cost at the AI provider's list prices.</div>
    {hbar(paid_rows, 640, label_w=270, highlight=("All app test builds together",))}</div>
  <div class="card"><div class="ct">The same 10-page site, before and after the tests</div><div class="cs">Cheaper and better at the same time: the first build ran out of budget, the new one finished with a higher score.</div>
    {hbar(site_rows, 20, label_w=270, highlight=("After the tests",))}</div>
  <h3>What else the tests caught before any customer saw it</h3>
  <div class="facts">
    <div class="fact"><b>An expensive dead end</b>The most expensive AI model cost the most in fix rounds and changed nothing. It is out of automatic fixing.</div>
    <div class="fact"><b>Hidden defects</b>A wrong panel colour and missing fonts that the old check scored as perfect. The check now catches them.</div>
    <div class="fact"><b>A small-site result</b>A 7-page shop cost ${T["small_usd"]:.2f} in total and matched {pct(T["small_score"])}. It shows what a smaller site costs.</div>
  </div>
</section>

<section class="page">
  <h2>Why the old way costs so much more</h2>
  <p class="lede">The old way is not a worse AI. It uses the AI in a costly pattern. The app was built to avoid that pattern.</p>
  <div class="card"><div class="ct">AI cost of the same 10-page site</div><div class="cs">The old way's September pass, priced three ways, against the app's whole build. All at the AI provider's list prices.</div>
    {hbar(cost_rows, 130, highlight=("Manasites app",))}</div>
  <div class="card"><div class="ct">How much the AI had to read</div><div class="cs">Tokens the AI read or wrote during the build. Most of the old way's tokens are the same history read again and again.</div>
    {hbar(token_rows, 220, highlight=("Manasites app",), fmt=millions)}</div>
  <div class="card">{ways_flow()}</div>
  <div class="facts">
    <div class="fact"><b>1 · Re-reading</b>The long session re-sends its whole history at every step. This is most of the cost.</div>
    <div class="fact"><b>2 · Model and checks</b>The old way used the top model for everything, and checked pages by showing screenshots to the AI.</div>
    <div class="fact"><b>3 · Hand steering</b>A developer's feedback adds rounds: {OLD["calls"]:,} AI calls against {APP["calls"]} in the app.</div>
  </div>
</section>

<section class="page">
  <h2>Is the quality the same?</h2>
  <p class="lede">{E(DATA["quality_lede"])}</p>
  {quality_html}
  {b_html}
</section>

<section class="page">
  <h2>What's next for us</h2>
  <p class="lede">Each step is useful on its own. The codes on the right show which decision a step waits for. About {rm_lo:g}–{rm_hi:g} developer-days in all, one after the other.</p>
  <div class="card">{rm_svg}
    <div class="legend"><span><i style="background:{BRAND}"></i>Now</span><span><i style="background:{S1}"></i>Before the first sale</span><span><i style="background:{S3}"></i>After that</span></div></div>
  <div class="facts">
    <div class="fact"><b>This week</b>The same-day test result, and a draft of the individual and agency plans for you to look at.</div>
    <div class="fact"><b>Before the first sale</b>Validation builds, the site's own fonts in every theme, the "never charged for undone work" rule, and payments for plans.</div>
    <div class="fact"><b>After that</b>The desktop update and the cheaper page building, which adds a little more margin.</div>
  </div>
  <div class="facts" style="margin-top:4mm">
    <div class="fact"><b>Price on the app's cost</b><span class="big">${APP["usd"]:.2f}</span>is the real AI cost of a 10-page site. The old way's cost does not apply to customers.</div>
    <div class="fact"><b>A site is the unit</b><span class="big">{APP["tokens_m"]:.0f}M tokens</span>for one 10-page site in the app. Plans can state an allowance in sites.</div>
    <div class="fact"><b>Our own client work</b><span class="big">about 1/{times_cost_lo:.0f}</span>of the AI cost if client sites start in the app and get hand-finished after.</div>
  </div>
</section>

<section class="page">
  <h2>Your decisions</h2>
  <p class="lede">Each card shows the options and a suggested default. Tick one box per card.</p>
  {dec_html}
  <p class="foot">All costs are measured from the AI logs of real builds, priced at the AI provider's list prices. The old way ran on a flat monthly plan, so these are the costs that work would have had on a pay-per-use account. Profit figures use the per-site prices proposed on 2 December and its cost model.</p>
</section>
</body></html>"""

pathlib.Path(OUT).write_text(HTML, encoding="utf-8")
print("ok", OUT, len(HTML))

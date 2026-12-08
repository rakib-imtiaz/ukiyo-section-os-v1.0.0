"""Manasites: what we work on next (for Patrick, 2 December 2026). No time estimates, by request.
   python next_tasks.py <out.html> <font.woff2>
   Same look as the 2 December update report. Capabilities only: no tech stack or AI vendor names."""
import base64, html, pathlib, sys

OUT, FONT = sys.argv[1:3]
E = html.escape

BRAND, BRAND_SOFT = "#3730A3", "#ECEBFB"
INK, INK2, INK3, LINE, FILL = "#151827", "#3F4356", "#6B6F82", "#DCDDE5", "#F4F4F8"
S1, S3, S4 = "#2a78d6", "#1baf7a", "#eda100"

GROUPS = [
    ("now", "Working on now", "No decision needed. These make every build better and cheaper.", BRAND, [
        ("Prove the new section finder, then switch it on",
         "It finds the sections of a page the way a person sees them. First it runs next to the old one on three builds, free; it goes live only if it is better.",
         "Fewer false findings, so fix rounds work on real problems only.", None),
        ("Show the picture compare in every check report",
         "Each section of the theme is compared with the website as a picture, next to the text compare. It is a report line first; it counts in the score only after it is tuned.",
         "Catches wrong colours, missing fonts and layout shifts that a text compare scores as perfect.", None),
        ("Bring the website's fonts into every theme",
         "Both test themes fell back to a plain font. A script will copy the website's own font files into the theme, and use Shopify's own fonts where they match.",
         "Headings and product names look like the original site, and the customer can still change fonts in the theme editor.", None),
        ("Make the check steadier and faster",
         "The same theme must always get the same score. Pages that only show the home page are left out, moving parts are stopped before the pictures, and the website side is read once and reused.",
         "Scores the customer can trust, and quicker checks.", None),
        ("Keep a fix only when the next check proves it helped",
         "After each fix step the changed pages are checked again. A fix that made things worse is undone.",
         "A fix round can no longer lower the score.", None),
    ]),
    ("decide", "Starts as soon as you decide", "Each card in the 2 December update has a suggested default. One tick starts the work.", S1, [
        ("Fix the page instructions, then test the cheaper page model again",
         "The product page showed one product on every product link: the instructions get a rule for this, for every model. Then the page test runs again.",
         "Could cut the cost of building pages by about two thirds.", "D9"),
        ("Three validation builds for the prices",
         "A small site, a large site, and five websites we have never built before.",
         "Turns the price proposal into firm prices and shows the real pass rate.", "D3"),
        ("Spending limits by site size",
         "An AI limit per build that fits the size of the site, and a monthly limit for the whole service.",
         "Large builds can finish; no single build can overspend.", "D7"),
        ("Fair charging for discarded work",
         "No charge for fix rounds the app removes. The $3.81 over-charged on early test builds goes back.",
         "Customers pay only for work they keep.", "D8"),
        ("Desktop app update",
         "The desktop app gets all the check repairs from this week.",
         "Desktop builds get the same truer scores as the web app.", "D10"),
    ]),
    ("after", "After the prices are set", "These build on the price decisions.", S3, [
        ("Per-site checkout",
         "The customer sees the price for the size of the site before the build and pays when the build passes the check.",
         "A clear price before the work begins.", "D1, D2"),
        ("Prices on the website",
         "The Small, Medium and Large prices go on the landing page, with the guarantee only when the pass rate supports it.",
         "Ready to sell.", "D4, D5"),
    ]),
]


DONE = [
    ("September to early October", "The desktop app and the build engine", [
        ("Control room and project list", "start builds, see every project, follow progress"),
        ("Guided \"do it for me\" flow", "three simple screens, then it runs by itself"),
        ("Website preview before anything starts", "the app shows the site and asks \"is this your website?\""),
        ("Store connection with a test edit", "plus a right-store check and store creation without a card"),
        ("Build, check, fix loop", "rebuilds the site as a theme, compares, fixes and reports"),
        ("Live progress and draft-theme upload", "and it rebuilds only what is missing"),
        ("Result report with before and after pictures", "handed over when a build finishes"),
        ("First test store built", "117 of 117 sections on 16 pages"),
    ]),
    ("October", "Protection, the server and the web version", [
        ("Copy protection", "sign-in with email codes, seats per plan, the recipe stays on our server"),
        ("Quality scoring on our server", "the customer's computer only takes the pictures"),
        ("Hidden marks per account and a tamper lock", "a leaked recipe can be traced; a changed app won't start"),
        ("Security review passed", "no serious problems found"),
        ("Our own AI engine", "with a cost meter and a hard spending limit per build"),
        ("Server set up", "secure web addresses; the code made private"),
        ("First working web version", "the same app as an online service"),
        ("Landing page and first price proposal", ""),
        ("First domain live with sign-in emails", ""),
        ("Every AI call recorded", "cost per build and spending limits for the whole service"),
        ("Guided store connection on the web", "a step-by-step page and a browser helper"),
        ("Cheaper models and a tidier web app", "and fewer store permissions asked"),
        ("Build panel says what a build is doing", "and what it waits for"),
    ]),
    ("November", "The product grows up", [
        ("Research: how big software firms ship desktop apps", "led to desktop prices by number of users"),
        ("Card payments built", "to replace the old checkout service, which closes in 2027"),
        ("New name Manasites", "manasites.com live with a new landing page and logo"),
        ("First Mac test version", "runs on both kinds of Mac"),
        ("Download page and self sign-up", "free starting credit, once per person"),
        ("Desktop installers 1.0.8", ""),
        ("No store needed to start", "download the theme as a zip with a setup pack; our own build stores"),
        ("Web builds in short steps", "cheaper and more reliable"),
        ("Up to 3 builds at the same time", "a waiting build holds no credits"),
        ("\"Keep me signed in\" and email typo hints", ""),
        ("New colour and motion across the app", "and one app address"),
        ("Clear stop when the AI limit is reached", "and Resume no longer starts a build again from step 1"),
    ]),
    ("30 November to 2 December", "Cost and quality", [
        ("Fix rounds in short steps", "80–95% cheaper per round"),
        ("Fair scoring and a guard for unreadable pages", "a theme that looks right is no longer pushed into paid rounds"),
        ("Spending limits per step and stop rules", "the best version is always kept"),
        ("Leaner builds", "turn limits on build steps; a paid check step removed"),
        ("Safer releases", "an update can't interrupt a running build"),
        ("Build form fixes", "website files required, long names, names that start with a digit"),
        ("Two full test builds", "10-page site $19.49 → $7.80; 7-page site 98.4% for $2.11"),
        ("Cost meter checked against the real AI bill", "and three fixes"),
        ("Research: the best way to check a copied website", ""),
        ("New quality check built and tested", "a new section finder, and a picture compare that finds colour and font mistakes"),
        ("Click-test repair", "1 → 10 of 11 pages read on a large site"),
        ("Most expensive model out of automatic fixing", ""),
        ("Two cheaper-model tests", "one is close; one cost more"),
        ("Price evidence and a price proposal", "$99 / $199 / $349 per site"),
    ]),
]


def done_block():
    tick = '<svg viewBox="0 0 20 20" width="15" height="15"><circle cx="10" cy="10" r="9" fill="#0ca30c"/><path d="M5.5 10.2l3 3 6-6.4" stroke="#fff" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    out = []
    for period, theme, items in DONE:
        rows = "".join(f'<div class="drow">{tick}<div><b>{E(t)}</b>{f"<span> · {E(s)}</span>" if s else ""}</div></div>' for t, s in items)
        out.append(f'<div class="dperiod"><div class="dph"><span class="dpd">{E(period)}</span><span class="dpt">{E(theme)}</span><span class="dpc">{len(items)} done</span></div><div class="dlist">{rows}</div></div>')
    return "".join(out)


DONE_COUNT = sum(len(items) for _, _, items in DONE)


def task(n, title, what, why, needs, color):
    tag = f'<span class="need">needs {E(needs)}</span>' if needs else '<span class="go">in progress</span>'
    return f'''<div class="task"><div class="num" style="background:{color}">{n}</div><div class="body">
      <div class="tt">{E(title)}{tag}</div><div class="what">{E(what)}</div><div class="why"><b>Why it matters:</b> {E(why)}</div></div></div>'''


def flow():
    labels = [("Working on now", BRAND), ("Your decisions", S1), ("Validation builds", S1), ("Per-site checkout", S3), ("Prices go live", S3)]
    w, gap = 122, 19
    out = ['<svg viewBox="0 0 688 64" width="100%" role="img" aria-label="order of work"><defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#6B6F82"/></marker></defs>']
    for i, (label, col) in enumerate(labels):
        x = i * (w + gap)
        out.append(f'<rect x="{x}" y="8" width="{w}" height="44" rx="9" fill="{col}"/>')
        out.append(f'<text x="{x + w / 2}" y="35" font-size="11" font-weight="650" fill="#fff" text-anchor="middle">{E(label)}</text>')
        if i < len(labels) - 1:
            out.append(f'<line x1="{x + w + 2}" y1="30" x2="{x + w + gap - 3}" y2="30" stroke="#6B6F82" stroke-width="1.6" marker-end="url(#a)"/>')
    out.append("</svg>")
    return "".join(out)


font_b64 = base64.b64encode(pathlib.Path(FONT).read_bytes()).decode()
sections = []
n = 0
for key, title, lede, color, tasks in GROUPS:
    items = []
    for t in tasks:
        n += 1
        items.append(task(n, *t, color))
    sections.append(f'<div class="group{" newpage" if key == "decide" else ""}"><h2><span class="bar" style="background:{color}"></span>{E(title)}</h2><p class="lede">{E(lede)}</p>{"".join(items)}</div>')

CSS = f"""
@font-face {{ font-family: 'Inter'; src: url(data:font/woff2;base64,{font_b64}) format('woff2'); font-weight: 100 900; }}
@page {{ size: A4; margin: 13mm 14mm 16mm; }}
* {{ box-sizing: border-box; }}
html {{ -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
body {{ margin: 0; font-family: 'Inter', 'Segoe UI', Arial, sans-serif; color: {INK}; font-size: 9.6pt; line-height: 1.45; }}
.kicker {{ font-size: 8.2pt; font-weight: 650; letter-spacing: .07em; text-transform: uppercase; color: {BRAND}; }}
h1 {{ font-size: 23pt; line-height: 1.1; letter-spacing: -.025em; margin: 2.5mm 0 2mm; font-weight: 720; }}
.sub {{ font-size: 10.4pt; color: {INK2}; margin: 0 0 4mm; max-width: 165mm; }}
.flowcard {{ border: 1px solid {LINE}; border-radius: 3mm; padding: 2mm 4mm; margin-bottom: 4mm; }}
h2 {{ font-size: 13.5pt; margin: 0 0 1mm; font-weight: 690; display: flex; align-items: center; gap: 2.5mm; }}
h2 .bar {{ width: 5px; height: 16px; border-radius: 2px; display: inline-block; }}
.lede {{ color: {INK2}; margin: 0 0 3mm; }}
.group {{ margin-bottom: 3.5mm; }}
h2 {{ break-after: avoid; }}
.lede {{ break-after: avoid; }}
.group.newpage {{ }}
.task {{ display: flex; gap: 3mm; border: 1px solid {LINE}; border-radius: 3mm; padding: 2.3mm 3.5mm; margin-bottom: 2mm; break-inside: avoid; }}
.num {{ flex: none; width: 22px; height: 22px; border-radius: 50%; color: #fff; font-weight: 700; font-size: 9.5pt; display: flex; align-items: center; justify-content: center; }}
.body {{ flex: 1; }}
.tt {{ font-weight: 660; font-size: 10.4pt; display: flex; justify-content: space-between; gap: 3mm; align-items: baseline; }}
.what {{ color: {INK2}; font-size: 9pt; margin-top: .8mm; }}
.why {{ color: {INK3}; font-size: 8.6pt; margin-top: .8mm; }}
.why b {{ color: {INK2}; font-weight: 620; }}
.need, .go {{ flex: none; font-size: 7.8pt; font-weight: 700; border-radius: 1.2mm; padding: .4mm 1.8mm; }}
.need {{ background: {BRAND_SOFT}; color: {BRAND}; }}
.go {{ background: #E3F6EE; color: #0F7A52; }}
.foot {{ font-size: 8pt; color: {INK3}; margin-top: 3mm; }}
.donehead {{ display: flex; align-items: baseline; gap: 3mm; margin: 0 0 3mm; }}
.donecount {{ background: #E3F6EE; color: #0F7A52; font-weight: 700; font-size: 9pt; border-radius: 1.5mm; padding: .6mm 2.2mm; }}
.dperiod {{ border: 1px solid {LINE}; border-radius: 3mm; padding: 2.6mm 3.5mm 2mm; margin-bottom: 3mm; break-inside: avoid; }}
.dph {{ display: flex; align-items: baseline; gap: 2.5mm; margin-bottom: 1.6mm; }}
.dpd {{ font-weight: 700; font-size: 10.2pt; }}
.dpt {{ color: {INK3}; font-size: 9pt; flex: 1; }}
.dpc {{ font-size: 8pt; font-weight: 700; color: #0F7A52; }}
.dlist {{ display: grid; grid-template-columns: 1fr 1fr; gap: 1.1mm 5mm; }}
.drow {{ display: flex; gap: 1.8mm; align-items: flex-start; font-size: 8.6pt; line-height: 1.35; }}
.drow svg {{ flex: none; margin-top: .3mm; }}
.drow b {{ font-weight: 620; }}
.drow span {{ color: {INK3}; }}
.nextpage {{ break-before: page; }}
"""

HTML = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Manasites Work Done and Next Tasks, 2 December 2026</title><style>{CSS}</style></head><body>
  <div class="kicker">Manasites · For Patrick · 2 December 2026</div>
  <h1>What's done, and what we work on next</h1>
  <p class="sub">Everything finished since September, then the tasks for the coming days in order.</p>
  <div class="donehead"><h2 style="margin:0"><span class="bar" style="background:#0ca30c"></span>Done so far</h2><span class="donecount">{DONE_COUNT} tasks done</span></div>
  {done_block()}
  <h2 style="font-size:17pt;margin-top:6mm"><span class="bar" style="background:{BRAND}"></span>What we work on next</h2>
  <p class="sub">The first group needs nothing from you. The second group starts when you tick the matching card (D-codes) in the 2 December update.</p>
  <div class="flowcard">{flow()}</div>
  {"".join(sections)}
  <p class="foot">Paid test builds run only on our own test websites, each with a spending limit, and never use customer credits.</p>
</body></html>"""

pathlib.Path(OUT).write_text(HTML, encoding="utf-8")
print("ok", OUT, len(HTML))

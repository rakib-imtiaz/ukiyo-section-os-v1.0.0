# Plan: predict the cost of a build when the customer uploads the zip

Date: 2026-12-11. Planning and research only. No code changed. No build, AI call, deploy or server login.

- Data: `build-cost-data.md` in this folder (15 web builds, read from the server on 2026-12-10).
- Backtest: `backtest.py` and `backtest-output.txt` in this folder (plain arithmetic on that table).
- Amounts are **AI cost in US dollars** unless a line says **credits**. Credits = AI cost × markup (2 today).

---

## 1. Answer in 5 lines

1. **Yes, we can predict the build part much better than today. "Almost exact" at upload is not possible.** The same site built twice already differs by 4% to 16%.
2. **How close:** about ±30% at upload with today's data (honest test), ±15–20% after the planning step, ±10–15% for the pages left once 2 or 3 pages are built. These last two are targets, not measured yet.
3. **Fix rounds cannot be predicted at upload** (0% to 38% of the build today, 50% to 149% on the old recipe). Give them their own line, their own limit, and an estimate before each round.
4. **Recommended:** scan the zip (no AI) → show "about $X, at most $Y" → estimate again after the planning step → show "used / to go" during the build → learn from every finished build.
5. **"At most $Y" becomes the hidden safety limit.** The customer never sets or raises a budget. The first step is display only: a better formula and logging. It needs no billing change.

---

## 2. How others do it

**Main finding: none of the AI builders I checked shows a price before the work.** They show a meter after the work, plus a cap. Their most common complaint is surprise cost. An honest "about / at most" before the build is a real difference.

### 2.1 AI app builders and coding agents

| Product | Before the work | After / during | Limit |
|---|---|---|---|
| Replit Agent | Confirm only, no price | Cost per checkpoint | Budget, alerts |
| Lovable | Plan mode, no price | Credits per message | Check-in at 20 credits |
| Bolt | Nothing | Token meter | Plan tokens |
| v0 | Nothing | Credits per message | Plan credits |
| Devin | Nothing | ACUs per session | Session limit, caps |
| Cursor | Nothing | Usage page | Spend limit |
| GitHub Copilot | Price list only | Usage page | Budget, alerts |
| Claude Code | Nothing | Running cost | `--max-budget-usd` |

- **Replit Agent.** "Effort-based pricing" since June 2025: one checkpoint per request, priced by the effort used. Simple requests cost under $0.25, complex ones more ([Replit blog](https://replit.com/blog/effort-based-pricing)). The docs say "Replit asks for confirmation before a paid action starts", and offer hard budget caps and spend alerts. The cost of a checkpoint shows after the work ([Replit docs](https://docs.replit.com/billing/ai-billing)).
  - Complaints: users reported $1,000 in one week and $20 for one prompt ([The Register, Sept 2025](https://www.theregister.com/2025/09/18/replit_agent3_pricing/)). Replit wrote that the model "can end up being more expensive over the lifetime of a project" and gave $10 of credits to users ([Replit recap](https://replit.com/blog/effort-based-pricing-recap)).
- **Lovable.** A build message is priced by the work done. The docs list examples (0.5 to 2.0 credits). The cost shows under the answer. A long build message **pauses at a check-in level (20 credits by default) and shows what it cost so far**. Plan mode costs 1 credit per message; the build is billed separately ([Lovable docs](https://docs.lovable.dev/introduction/credits-and-usage), [Plan mode](https://docs.lovable.dev/features/plan-mode)).
- **Bolt.** Priced in tokens. "Most of your token usage comes from Bolt reading, understanding, and syncing your project files, so larger projects use more tokens per message" ([Bolt support](https://support.bolt.new/best-practices/maximizing-token-efficiency)). Users complain about fix loops that burn tokens.
- **v0.** Moved from message counts to token metering in May 2025 ([Vercel blog](https://vercel.com/blog/updated-v0-pricing)). The community thread is full of "we pay for every error" complaints ([Vercel community](https://community.vercel.com/t/updated-v0-pricing/10612)).
- **Devin.** Priced in ACUs. Use depends on "number and complexity of actions". No estimate before a session. Usage shows per session ([Devin docs](https://docs.devin.ai/admin/billing/usage)). At the session limit Devin "goes to sleep" until the user wakes it ([Cognition help](https://knowledge.cognition.ai/articles/1715208244-for-people-confused-about-session-credit-limits)). That is the same friction as our "raise your budget".
- **Cursor.** Changed Pro from request counts to usage in June 2025. Users got surprise bills. Cursor apologised and refunded ([Cursor blog](https://cursor.com/blog/june-2025-pricing), [TechCrunch](https://techcrunch.com/2025/07/07/cursor-apologizes-for-unclear-pricing-changes-that-upset-users/)).
- **GitHub Copilot.** Used "premium requests" with a multiplier per model. Budgets start at $0, so extra requests are refused until the user sets a budget. Alerts at 75%, 90% and 100% ([GitHub docs](https://docs.github.com/en/billing/concepts/product-billing/github-copilot-premium-requests)). Since June 2026 it bills by tokens ([GitHub docs](https://docs.github.com/en/copilot/reference/copilot-billing/request-based-billing-legacy/what-changed-with-billing)).
- **Claude Code and the API.** A headless run stops at `--max-budget-usd` ([Claude Code docs](https://code.claude.com/docs/en/costs)). The token-counting endpoint is free and counts **input** tokens before a request ([token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting)). It cannot know the output tokens or how many turns an agent will take.
- **Windsurf** dropped its "flow action credits" and charges per user prompt only, because users could not predict the old unit ([Windsurf pricing post](https://devin.ai/blog/pricing-windsurf); date not checked).

**Two research papers that matter for us:**

- **Bai et al., 2026** ([arXiv 2604.22750](https://arxiv.org/abs/2604.22750)): 8 models on real coding tasks. The same task differs about 2× between runs on average, and up to 30×. When the AI guesses its own token use before the run, the link to real use is weak (correlation 0.39 at best) and the guess is too low. Expert "difficulty" ratings are also weak. The authors advise coarse estimates for warnings and approvals, not exact quotes.
- **TokenCast, 2026** ([arXiv 2609.35760](https://arxiv.org/abs/2609.35760)): forecast **during** the run from the parts already done. Error 14.5% lower than the best other method. No extra AI calls.

### 2.2 Conversion tools and agencies

- **Agencies quote by unique template, not by page.** "The most common budgeting mistake is counting pages." "Fifty product pages sharing one template is cheap; five pages that each need their own layout is not." With a fixed scope, "the agency absorbs estimation risk, which is why fixed-scope quotes carry a margin for the unknown" ([1Digital](https://www.1digitalagency.com/web-design-pricing/)).
- **Freelance offers** use packages by page count ("up to 3 pages") or tiers such as $799 / $999 / $4,999 ([PeoplePerHour](https://www.peopleperhour.com/hourlie/convert-your-figma-design-to-a-shopify-theme/1140091), [Clutch](https://clutch.co/profile/hawk-pixel-digital/ecommerce-package); read from search results only).
- **Design-to-code tools** (Locofy, Builder.io, Anima) sell a plan plus tokens or credits, and complex designs use more. I found no price shown before a conversion. These are third-party reads, not checked on the official pages ([comparison](https://toolquestor.com/vs/locofyai-vs-builderio)).
- Our own Dec 2 evidence still holds: a person charges $200 to $2,000 for this job (`_deliverables/2026-12-02_pricing/`).

### 2.3 "Upload a file, get a price": the closest match

- **Xometry** (custom parts). The customer uploads a CAD file. Software reads the geometry. A model trained on past jobs gives an instant price ([Xometry](https://www.xometry.com/how-xometry-works/), [quoting engine](https://xometry.eu/en/instant-quoting-engine/)).
- **Translation.** The agency analyses the file before work. Repeated or near-repeated text counts as fewer "weighted words": 10% to 60% of the full rate ([Smartling](https://help.smartling.com/hc/en-us/articles/1260802347770)). This is our "shared designs" discount.

### 2.4 Cloud and token estimators

- **Infracost** reads Terraform code before deploy. It prices fixed resources at list price for a full month. Usage-based resources need a usage file, else it assumes a default ([Infracost](https://infracost.io/usage-file)). Lesson: split the part we can count from the part we must assume, and show them apart.
- **AWS and GCP calculators**: the user types the usage; the tool multiplies by list prices ([AWS calculator](https://calculator.aws/); not researched in depth).
- **Token counting**: input is known before a call, output is not. So a pure tokenizer estimate is not enough for an agent.

### 2.5 Estimation methods that map to our problem

| Method | Idea | Use for us |
|---|---|---|
| Function points, COCOMO | Size × multipliers | Our formula shape |
| Cone of uncertainty | Early = wide | Estimate again later |
| Reference class | Past real outcomes | "Builds like yours" |
| Quantile / conformal | Honest ranges | "At most" number |
| Bayesian updating | Prior + new facts | Learn per build, per page |

- **COCOMO II**: effort = constant × size × cost drivers, tuned on local data ([model manual](https://student.cs.uwaterloo.ca/~cs430/CII_modelman2000.0.pdf)). Ours: fixed + sections × rate × tech factor.
- **Cone of uncertainty**: an estimate at the first idea can be wrong by 4× each way; it narrows when the scope is fixed ([Construx](https://www.construx.com/blog/the-cone-of-uncertainty/)). Our planning step fixes the scope.
- **Reference class forecasting**: predict from what similar past projects really cost, not from the plan of this one ([overview](https://en.wikipedia.org/wiki/Reference_class_forecasting)).
- **Conformal prediction**: makes a range that holds the real value a set share of the time, also with small data ([Romano et al., 2019](https://arxiv.org/abs/1905.03222)).

### 2.6 How to show an estimate

- **People prefer a range to one number**, also against a safe single number at the top of the range. But a very wide range loses ([Chicago Booth Review](https://www.chicagobooth.edu/review/late-deliveries-annoy-customers-dont-have-to); Hu, Gaertig, Dietvorst, [Management Science 2025](https://ideas.repec.org/a/inm/ormnsc/v71y2025i9p7497-7515.html)).
- **Movers in the US**: a binding estimate means the customer never pays more. A "not-to-exceed" estimate means the customer pays the lower of the estimate and the real cost ([49 CFR 375.403](https://www.law.cornell.edu/cfr/text/49/375.403), [FreightWaves](https://www.freightwaves.com/checkpoint/moving-estimates-explained.md)).
- **Arrival-time systems** aim high on purpose, because late is worse than early ([Uber DeepETA](https://www.uber.com/en-US/blog/deepeta-how-uber-predicts-arrival-times/)). For us: over the estimate is worse than under.

### 2.7 What to copy and what to avoid

**Copy:**

- Plan first, then build (Lovable, Replit).
- Price by unique template and by repeated content (agencies, translation).
- Scan the uploaded file and price it at once (Xometry).
- A narrow range with a top the customer can trust (range research, movers).
- Forecast again during the run (TokenCast). Aim the top number high on purpose.
- Hard limits and alerts, but for the owner, not as a customer task.

**Avoid:**

- A meter only, with the price known after the work.
- A stop in the middle with no number ("raise your budget", Devin's sleep).
- A range so wide it says nothing (today: $28 to $72 for one site).
- Asking the AI to guess its own cost. Let it count sections; we do the maths.
- Charging for our own failures. We already charge $0 for a failed run: keep it, and say it.
- Changing the price unit without warning (Cursor, v0).

---

## 3. What drives our cost

Source: `build-cost-data.md`. Nine builds have a split per step and Sonnet pages. They come from only **4 sites**.

| Driver | What the data says | How sure |
|---|---|---|
| Fixed part | $0.50–$1.37, about $0.90 | Medium |
| Per page | $0.14–$0.50 | Medium |
| Page size | Small pages cost half | Low–medium |
| 3D (three.js) | About +30% per page | Low (1 site) |
| AI model | Up to 6× either way | Low (1 site) |
| Fix rounds | 0–38% of the build | Low |
| Same site again | ±4% to ±16% | Medium |

**Fixed part** (getting ready + planning + theme setup + store setup + wrap-up):

- About $0.90 per build on average. Theme setup is the biggest part ($0.21–$0.59), then planning ($0.11–$0.35).
- It was $0.50–$0.67 in the five earlier step builds (Hearth and Wick, 3D furniture). It is $0.90–$1.37 in the six later ones (Omari, Warriors Council; mean $1.07). The table cannot say why: a newer recipe, or other sites.
- On a small site it is 30% to 40% of the build. Today's formula has no fixed part.

**Per page** (one page step each):

| Site | Pages | Per page | Source per page |
|---|---|---|---|
| Hearth and Wick | 6 | $0.14 | 8 KB |
| WC | 46 | $0.23 | 10 KB |
| Warriors Council | 16 | $0.25–$0.35 | not usable |
| Omari | 7 | $0.36–$0.42 | 76 KB |
| 3D furniture | 10 | $0.50 | 69 KB |

- **Page steps are the main cost:** 48% of the build on the smallest site, 89% on the 46-page site.
- **Page count alone explains little.** The cost per page moves 3.7× between sites.
- **Small pages cost about half.** The two sites with about 10 KB of source per page cost $0.14 and $0.23 per page. The others cost $0.36 to $0.50.
- **"Shared designs" and "small pages" are the same signal in this table.** WC's 46 pages reuse parts, so each page has little source of its own. I cannot separate the two with this data.
- **Raw source size breaks on one site.** Warriors Council has 10 MB of source for 16 pages (data or bundled files). The scan must count page code only.
- **The best driver we know is the number of sections ("bands").** The Dec 2 review found $0.048 per band on 3 sites ($0.041–$0.055). The band counts of Omari and Warriors Council are on the server, not in this table.

**Heavy tech:**

- The three.js site costs $0.50 per page. Omari has the same source size per page and no such library: $0.36–$0.42. So about +30%, from one site.
- GSAP and framer-motion without three.js (Warriors Council, WC) show no extra cost per page.
- Heavy tech shows more in fix rounds: the 3D site has the highest fix share (38% now, 149% on the old recipe).

**AI model:**

- Hearth and Wick pages on Haiku: $0.14 against $0.82 on Sonnet (17%).
- On DeepSeek the page steps cost $0.78 and finished 1 of 6 pages. Six Sonnet pages of that site cost $0.82.
- Old fix rounds on Opus cost $1.61 to $8.85 each. Today's Sonnet rounds cost $0.12 to $0.66.
- So the estimate must know which model each step uses. One site only.

**Fix rounds:**

- Six builds had a real check. Two needed no fix. Four spent 23%, 24%, 30% and 38% of the build cost on fixes.
- The two old-recipe builds spent 50% and 149%.
- Nothing in the zip tells us which case a build will be. The check itself is free, and after it we know the number of findings.

**Repeat-run noise (the floor for any estimate):**

- Omari three times: $3.52, $3.86, $4.09 (−8% to +7% around the mean).
- Hearth and Wick two times: ±4%. Warriors Council two times: $4.84 and $6.72 (±16%).
- The paper in 2.1 found about 2× between runs for general coding agents. Our step builds are much steadier.

**Where 15 builds are too few:**

- 4 sites with usable step data. All are the owner's test sites. No stranger's site.
- 1 site with three.js. 1 site above 16 pages. No site with 5 pages or fewer.
- 4 builds with fix rounds on today's recipe.
- 2 builds on other models, both on the smallest site.
- **But:** the usage log holds about 110 single page steps. A fit per page step has far more data than a fit per build (see 4, way 4).

**One code fact:** the page count at upload comes from `listRoutes()` in `server/factory/intake.ts`, not from `server/workspace.ts`. It counts files in `pages/`, `src/pages/`, `app/` and `src/routes/`. It drops dynamic routes and stops at 24 pages. The build plan counts pages again in the planning step. So the count the estimate uses can differ from the count the build uses. Nobody logs both today.

---

## 4. Ways to get more accurate

Ranked by accuracy gained for the work it takes.

| # | Way | Gain | Effort | Billing OK? |
|---|---|---|---|---|
| 1 | Scan the zip better | High | 2–3 days | No |
| 2 | Estimate again after planning | High | 1–2 days | No (display) |
| 3 | Live "used / to go" | High | 1–2 days | No (display) |
| 4 | Fit per page step + learn | Medium–high | 1–2 days | No |
| 5 | Own line for fix rounds | High | 1 day | No (display) |
| 6 | Honest ranges | Medium | 0.5 day | No |
| 7 | Predict tokens per step | Medium | 2 days | No |
| 8 | Measure the rendered pages | Medium | 2 days | No |
| 9 | Cheap AI count at upload | Medium | 1 day | Small AI cost |
| 10 | Price after the first page | High | 2 days | Yes |
| 11 | Fixed price after scan | Certainty | 2 days | Yes |
| 12 | Make builds vary less | Medium | Ongoing | No |
| 13 | Remember the same site | Small | 0.5 day | No |
| 14 | Richer models later | Unknown | Later | No |

1. **Scan the zip better (no AI, about 1 second).** Read the router, not only the folders. Count unique page components, sections per page, the code each page pulls in, shared code, 3D and animation libraries, forms and pop-ups, data files, images. Details in 5.2. This attacks the two biggest errors: the page count and the 3.7× spread per page.
2. **Estimate again after the planning step.** The planning step costs $0.11–$0.35 of AI. It writes the real page list, the bands per page, the features and the model per page (`qa/state/inventory.json`). Today nobody uses it for the estimate. The build goes on by itself when the new number is inside the first "at most". It asks only when the site is bigger than the scan said.
3. **Live estimate during the build.** After each page: "$3.20 used, about $4.60 to go". The first 2 or 3 pages tell us this site's real rate, because the spread comes from the site, not from luck.
4. **Fit per page step, and refit after every build.** About 110 page steps are already in `ai-usage.jsonl` (field `step`). Join each with its page's bands and source size. Log predicted against actual from now on.
5. **A separate line for fix rounds.** Keep them out of the build number. Show an allowance at the start. Before each round, estimate from the number of findings (the fix planner already knows its steps and their caps).
6. **Honest ranges.** Keep the ratio real ÷ predicted of every finished build. "About" uses the middle ratio. "At most" uses a high one (see 5.4).
7. **Predict tokens per step, then apply prices.** A model switch, a price change or a quality tier then re-prices the history. It does not throw it away.
8. **Measure the rendered pages.** The preview step already serves the site in a locked browser. Count the top-level sections, the page height, images and canvas per route. This measures what the check compares.
9. **A cheap AI count at upload.** A small model reads the page files and returns pages and sections as JSON (about 1 to 5 cents, my estimate). Use it to count, never to guess the cost (2.1: AI cost guesses are weak). It must show on the Usage page.
10. **Price after the first page.** The fixed steps plus one page cost about $0.70 to $1.90 of AI. After them we know the site's rate. A firm price at that point would be close.
11. **Fixed price after scan, or "not-to-exceed".** This does not make the model better. It moves the error from the customer to us. With markup 2 we lose cash on a build only when the AI cost passes 2× the "at most" point.
12. **Make builds vary less.** A dollar cap per page step, scripts for the mechanical steps, one build step per shared template. Less spread means a better estimate.
13. **Remember the same site.** Same zip hash as an earlier build: use that build's real cost (±4% to ±16%).
14. **Richer models later.** Regression on log cost at about 30 sites; boosted trees with quantile loss at about 100. Not before.

---

## 5. Recommended design

### 5.1 The flow

```
Upload zip
   │  scan, no AI, about 1 s
   ▼
"About $9 · at most $14"  ──►  Start building        (no budget question)
   │
Planning step (first paid step, about $0.50 to $1 of credits)
   │  new estimate from the real plan
   ├─ inside the first "at most"  ──►  goes on by itself
   └─ above it  ──►  one question: "Your site is bigger than we counted … Continue?"
   │
Page steps:  "$3.20 used · about $4.60 to go"        (new forecast after each page)
   │
Check (free)  ──►  fix round?  "This round: about $1, at most $2"
   │
Done:  "Used $7.90. Our estimate was $8.40."  ──►  row saved  ──►  numbers refit
```

### 5.2 The inputs: what the scan reads from the zip

Rules: parse only. Never run the customer's code. Limits on file count, file size and time. New file `server/factory/site-features.ts`, called from `ingestUpload()`; result saved in `intake.json`.

| Feature | How |
|---|---|
| Pages (routes) | Router config + page folders |
| Templates | Routes per page component |
| Sections per page | Top-level JSX of the page |
| Page code size | Page file + what it imports |
| Shared code share | Imports used by many pages |
| 3D / animation | Imports: three, gsap, lottie… |
| Interactive parts | Dialog, tabs, carousel, forms |
| Data pages | Data files, item counts |
| Assets | Images, video, fonts |
| Styling | Tailwind, CSS modules… |
| Origin | Lovable / Bolt / v0 marks |

- **Routes:** read `<Route path>` and `createBrowserRouter` in the app's router file, plus Next and Remix folders. Count static routes, dynamic routes (`/products/:slug`) and the 404 page apart. No limit of 24.
- **Templates:** routes that render the same component count as one template.
- **Sections:** count the top-level children of the page component (`<Hero/>`, `<Features/>`, `<section>`), without the nav bar and footer. This is the scan's stand-in for the plan's bands.
- **Page code size:** bytes of the page file and the local files it imports, in src only. Skip data files and any file above about 200 KB. This fixes the Warriors Council problem.
- **Unknown cases:** when the scan cannot find routes, say so and fall back to the typical range (as today).

### 5.3 The model

Start simple and explainable. Three stages, same shape.

**Stage A, at upload (scan):**

```
build = fixed + (sections × rate per section) × tech factor
```

- `fixed` = $0.90 (use $1.05 if the later builds hold).
- `rate per section` = $0.048 (the Dec 2 band rule).
- `tech factor` = 1.3 for three.js, 1.0 for all else until data shows more.
- Dynamic routes of one template count once.
- **Fallback when sections cannot be counted** (this is the version I backtested in 6.1): `fixed + pages × $0.20` for small pages (under 15 KB of page code each), `× $0.40` for the others.

**Stage B, after the planning step:**

- Same formula with the plan's own `band_count` per page.
- Price each page at the model the plan chose for it.
- Fixed part: use what the build has really spent so far.

**Stage C, during the page steps:**

- `to go = predicted cost of the pages left × site ratio`.
- `site ratio = (w + real cost of pages done) ÷ (w + predicted cost of pages done)`, with `w` = about 3 average pages. So one odd page does not swing the number. Keep the ratio between 0.5 and 2.5.

**Fix rounds:**

- At the start: an allowance of 40% of the build, shown as "up to".
- Before each round: number of fix steps × the usual cost per step (about $0.12), at most the sum of the step caps.

**Models and tiers:** keep tokens per step in the record. The price table turns tokens into dollars. A cheaper tier or a price change is then a new price table, not a new model.

**When to move to something richer:**

- At about 30 different sites: regression on log cost with these same features.
- At about 100 sites: boosted trees with quantile loss.
- Keep the simple formula as a guard. When the two differ by more than 50%, show the wider range.

### 5.4 Ranges: how they are made and kept honest

- For each finished build keep `r = real ÷ predicted`. One site counts once (mean of its repeats).
- **"About"** = predicted × the middle `r`.
- **"At most"** = predicted × a high `r`: with `n` past sites, the `ceil((n+1) × 0.9)`-th smallest. This is the conformal rule. It needs **9 sites for 90%** and **19 sites for 95%**.
- **Today we have 4 sites.** So no calibrated range yet. Start with fixed factors: build × 1.15 for "about" (typical fix work included), build × 1.6 for "at most". In the table the worst real total was 1.35× the predicted build.
- Never show a range narrower than the repeat noise (±15%).
- Wider on purpose when the scan is unsure or the site is outside what we have seen (above 50 pages, a new 3D library, unknown framework).
- Weekly check: the share of builds above "at most" must stay under the target. If it is higher, the factor goes up by itself.
- Round up to whole dollars of credits.

### 5.5 How it learns

1. When a build ends, write one record: features, each estimate shown, real cost per step.
2. Refit the fixed part, the rate per section and the factors on all page-step rows. Weight new builds more (half weight after about 30 builds).
3. Tag each record with the recipe version, the model per step and the price table. After a recipe or price change, re-price the logged tokens and start the ratios again from the old ones as a prior.
4. Leave out failed and waived runs. A build that stopped at a limit only says "it cost at least this much".
5. New numbers go live only when the backtest (6.2) is not worse. The numbers live in a setting, as `MANASITES_QUOTE_AI_PER_PAGE_USD` does today.
6. Admin page: a chart of predicted against real, and the builds that went above "at most".

### 5.6 The hidden safety limit (replaces "raise your budget")

Today: the customer picks a budget (default $10). The run holds it and stops there. The customer must raise it and press Resume.

Proposed:

1. **No budget question.** The build holds "at most" (credits) by itself. The engine's limit stays hold ÷ markup, as today.
2. **Too few credits at the start:** "This build can use up to $14. You have $6. Add credits." No budget word.
3. **A limit per page step:** the larger of $1.00 and 3× that page's predicted cost. The engine flag exists (`--max-session-usd`, used by fix steps). A page at its limit counts as a failed try; the retry and skip rules exist.
4. **After the planning step:** new "at most" inside the first one → go on. Above it → one question with the new numbers. This comes after about $0.50 to $1 of credits, not in the middle of the pages.
5. **During the pages**, when the forecast passes "at most":
   - With the "not-to-exceed" promise (needs OK): the build goes on. The customer pays "at most". We pay the rest.
   - Without it: the build pauses with an exact ask: "It needs about $3 more to finish 4 pages." One button.
6. **Hard limit, never shown:** AI cost = 0.9 × "at most" in credits. At markup 2 this is about 2.5× to 3× the estimate, the point where the build would cost us more than the customer paid. The build parks, keeps its work, and the owner gets an alert. The customer reads: "We paused this build to check it. You pay no more than $14."
7. **Owner alerts:** every build above "at most", every step at its limit, and a weekly list.

The two old-recipe builds in the table ($19.49 and $13.02) are above every estimate. They ran steps twice after a bug and used costly fix sessions. No formula covers an engine bug. The hard limit does.

### 5.7 What the customer sees (wording drafts)

Rules: credits only. Never AI prices, never the markup. Say "AI engine". Say what is true.

- **Review tile:** label "Estimate", value **"About $9"**, note "at most $14 · you pay only what it uses".
- **Details:** "We read your files: 12 pages, 9 different designs, 3D effects. Builds like this use about $9 of credits."
  - Display-only phase: "Most builds like this stay under $14."
  - With the promise: "This build will not use more than $14."
- **Fix rounds:** "After the build, the AI engine compares each page with your website and fixes what differs. A fix round uses about $1. Up to 3 rounds: at most $3."
- **Scan unsure:** "We could not count the pages in your files. Most websites use $5 to $13. You get the exact estimate after the planning step."
- **After planning, inside:** "Plan ready: 12 pages. New estimate: about $8, at most $11."
- **After planning, bigger:** "Your website is bigger than we counted: 31 pages, not 12. New estimate: about $19, at most $26. Continue?" Buttons: "Continue" / "Stop here". Under them: "If you stop, you pay only the planning step."
- **During the build:** "$3.20 used · about $4.60 to go". State word: "On track" or "A little above the estimate".
- **Before a fix round:** "Fix round 2: 14 differences on 5 pages. About $1, at most $2."
- **Done:** "Done. This build used $7.90 of credits. Our estimate was $8.40."
- **Too few credits:** "This build can use up to $14. You have $6 of credits. Add credits to start."
- **Hard limit:** "We paused this build to check it. Everything built is kept. You pay no more than $14."

### 5.8 What to start logging now

Every build without these fields is lost data. One line per build and stage in a new server file (for example `.factory/estimates.jsonl`). AI dollars stay on the server.

- **At upload:** scan version; every feature of 5.2; page count the wizard showed; the estimate shown (about, at most); formula version; markup; recipe version; model per step.
- **After planning:** pages, bands, features and model per page from `inventory.json`; the new estimate.
- **Per step:** predicted cost; real cost and tokens (input, output, cache read, cache write); turns; retries. The real cost per step is already in `ai-usage.jsonl`.
- **Per fix round:** findings before, steps, cost, score before and after.
- **At the end:** status; real total; credits charged; stopped at a limit or not; pages skipped.
- **Site key:** a hash of the zip, so repeats of one site count once.
- No source code in the log. Counts only.

---

## 6. How we prove it works

### 6.1 Quick backtest on the table (done)

**This is not proof.** I chose the new formula's numbers while looking at these same builds. Two of the nine also set today's range. Both formulas use the plan's page count; at upload today's counter stops at 24 pages, so WC would have shown at most $15–$38 of credits, not $28–$72.

Formulas (AI cost):

- **Today:** pages × $0.30 to pages × $0.78. Main number for the test: the middle, pages × $0.54.
- **New (fallback version of 5.3):** build = $0.90 + pages × $0.20 (small pages) or × $0.40, × 1.3 with three.js. "About" = build × 1.15. "At most" = build × 1.6.

| Build | Pages | Real | Today | New about | New at most |
|---|---|---|---|---|---|
| H&W (after) | 6 | 1.85 | 1.80–4.68 | 2.42 | 3.36 |
| H&W (fix steps) | 6 | 2.11 | 1.80–4.68 | 2.42 | 3.36 |
| 3D fresh | 10 | 7.80 | 3.00–7.80 | 7.01 | 9.76 |
| Omari Rose | 7 | 4.09 | 2.10–5.46 | 4.25 | 5.92 |
| omari | 7 | 5.01 | 2.10–5.46 | 4.25 | 5.92 |
| Omari` | 7 | 3.52 | 2.10–5.46 | 4.25 | 5.92 |
| WC | 46 | 12.13 | 13.80–35.88 | 11.62 | 16.16 |
| Warriors Council | 16 | 8.35 | 4.80–12.48 | 8.39 | 11.68 |
| WC1 | 16 | 4.84 | 4.80–12.48 | 8.39 | 11.68 |

| Measure | Today | New |
|---|---|---|
| Mean error, main number | 43% | 19% |
| Median error | 31% | 15% |
| Range, top ÷ bottom | 2.6× | 1.4× |
| Real cost covered | 8 of 9 in range | 9 of 9 under top |
| Build part only, mean error | 44% | 16% |

**The honest test: leave one site out.** Fit the numbers without a site, then predict that site.

| Model | Mean error | Median |
|---|---|---|
| Fixed + per page only | 35% | 33% |
| New formula | 29% | 28% |

- So expect about **±30% at upload** for the build part from the data we have, not ±15%.
- The worst cases: WC −41% (the only other small-page site is tiny) and WC1 +49% (a cheap repeat run).
- Not in the test: Eco Eli and Hearth and Wick (before) (old one-session recipe, never finished), the two builds on other models, and the two old-recipe builds named in 5.6.

**The same in credits** (markup 2, rounded up):

| Site | Today shows | New would show | Real × 2 |
|---|---|---|---|
| Hearth and Wick | $4–$10 | about $5, at most $7 | $3.70–$4.22 |
| Omari | $5–$11 | about $9, at most $12 | $7.04–$10.02 |
| 3D furniture | $6–$16 | about $15, at most $20 | $15.60 |
| Warriors Council | $10–$25 | about $17, at most $24 | $9.68–$16.70 |
| WC (46 pages) | $28–$72 | about $24, at most $33 | $24.26 |

### 6.2 The real backtest (phase 0, costs nothing)

1. Read-only script on the server: for the 15 builds, run the scan on the stored source and read each `inventory.json` and the per-step costs.
2. **Test the band rule out of sample.** It was written on Dec 1–2. The Omari and Warriors Council builds came later. If $0.048 per band holds there, stage B is sound.
3. Fit per page step (about 110 rows) with leave-one-site-out. Compare three inputs: pages only, scan sections, plan bands.
4. Report the error at each stage: upload, after planning, after 3 pages.

### 6.3 Targets

| Stage | Target for 8 of 10 builds |
|---|---|
| At upload | Within ±30% |
| After planning | Within ±20% |
| After 3 pages (rest) | Within ±15% |
| "At most" | Passed by under 1 in 20 |

- Bias: the mean signed error stays inside ±10%.
- Range: "at most" ÷ "about" at 1.5 or less after planning.

### 6.4 What to watch after launch

- Real ÷ predicted per build, by site type, each week.
- Share of builds above "at most". Share that paused for money (target: none in the build part).
- Scan page count against plan page count.
- A jump after a recipe, model or price change. Alarm when the middle ratio of the last 10 builds leaves 0.85–1.15.
- Fix rounds: share of builds with 0, 1, 2+ rounds, and cost per round.
- How often customers stop at the "bigger than we counted" question.

---

## 7. Phases

| Phase | What | Effort | OK needed |
|---|---|---|---|
| 0 | Backfill + real backtest | 0.5–1 day | Owner: read the server |
| 1 | Logging + new formula | 1–2 days | No (display only) |
| 2 | Full scan + plan + live line | 5–7 days | No (display only) |
| 3 | Hidden limit, no budget | 2–3 days | **Owner + Patrick** |
| 4 | "At most" as a promise | 2 days | **Owner + Patrick** |
| 5 | Calibrated ranges, auto-refit | 1–2 days | No |

- **Phase 0 (smallest useful step).** The script of 6.2. No customer change. It tells us which numbers to ship.
- **Phase 1.** Start the logging of 5.8. Add a mini scan at upload: page code size, and three.js from `package.json`. Change `server/hosted/quote.ts` to fixed + per page by page size × 3D factor. Show "About $X · at most $Y" on the review tile and in the budget pop-up. The pop-up's recommended budget becomes "at most". Billing does not change.
- **Phase 2.** The full scan (5.2). The new estimate after the planning step and the "used / to go" line on the progress card. The fix-round line. Still display only: the budget pop-up stays.
- **Phase 3.** Remove the budget pop-up. Hold "at most" by itself. Limits per step. The one question after planning. Owner alerts. This changes what a build may charge, and the hold is in the Cloud: a Cloud deploy.
- **Phase 4.** The "not-to-exceed" promise: we pay above "at most". Later options: a firm price after the first page, price per quality tier.
- **Phase 5.** When about 20 different sites are logged: ranges from real ratios, automatic refit, the drift alarm.

A free planning step before the customer confirms also needs the owner's OK: we would pay about $0.30 to $0.60 of AI for each started wizard.

---

## 8. Risks and open questions

**Risks:**

- **Thin data.** 4 sites, all the owner's tests. The first stranger's site can fall outside. Mitigation: wide "at most", the hard limit, phase 0.
- **A low "about" anchors the customer.** Then a higher bill feels like a broken promise. Mitigation: aim "about" a little high; show "at most" next to it always.
- **Recipe, model and price changes move the cost.** The fixed part already rose from about $0.60 to about $1.07. Mitigation: version tags, tokens in the log, the drift alarm.
- **The scan is fooled.** Unusual routers, pages built from data, big bundled files. Mitigation: say "we could not count", fall back, correct after planning.
- **Builds from a link have no zip.** They keep the typical range until the planning step. Way 8 (measure the rendered pages) can cover them later.
- **Fix rounds stay a wild card.** Their own line and limit contain them; they do not predict them.
- **Engine bugs.** Steps that run twice, a wrong check score. No estimate covers them. The hard limit and the "failed run costs nothing" rule do.
- **Free planning can be abused.** Limit it per account and per day, or charge it as the first step (my default).
- **The promise costs us on bad builds.** Small at markup 2, but real. The weekly list shows it.
- **Privacy.** The log holds counts and library names, never source code.
- **Whole-dollar rounding** is coarse for a $2 build. Consider half dollars under $5.

**Open questions:**

1. Does the web app stay on "credits = cost × markup"? The Dec 2 review advised fixed prices per site size. With fixed prices the scan picks the tier and sets the limits, and the customer needs no range.
2. Which page count did the wizard show for the 15 builds? Not logged. Phase 0 can rebuild it.
3. Why did the fixed part rise after Dec 2?
4. Does a three.js site really cost 30% more per page, or does it only have more sections?
5. How many sections does the scan find against the plan's bands? Phase 0 answers it.
6. Can the planning step run before a store is connected? Today it starts from the preflight's files.

---

## Decisions for the owner and Patrick

| # | Decision | My default |
|---|---|---|
| D1 | Read the server for phase 0? | Yes (read-only) |
| D2 | Ship phase 1 and 2 (display only)? | Yes |
| D3 | Remove the budget question (phase 3)? | Yes, after phase 2 data |
| D4 | Promise "at most" and pay above it? | Yes, with the hard limit |
| D5 | Planning step: free or charged? | Charged, as the first step |
| D6 | Fix rounds by default | On, up to 3, own limit |
| D7 | Good enough accuracy | ±20% after planning |

D3, D4 and D5 change how customers are charged. They need both of you.

---

## Lines for `TODO.md` (I did not edit it)

- [ ] **You (decide):** cost estimate plan, decisions D1–D7 (`_deliverables/2026-12-11_cost-estimate-plan/PLAN.md`). D3–D5 also need Patrick.
- [ ] **Claude (after D1):** phase 0: read-only backfill of scan features, plan bands and per-step costs for the 15 builds; test the band rule on Omari and Warriors Council.
- [ ] **Claude (after D2):** phase 1: log features, estimates and real cost per step; new formula in `server/hosted/quote.ts`; "About $X · at most $Y".
- [ ] **Claude (after phase 1):** phase 2: full zip scan, estimate after the planning step, live "used / to go", fix-round line.
- [ ] **You + Patrick, then Claude:** phase 3 and 4: no budget question, hidden safety limit, "at most" as a promise. This closes the open item "per-build budget" of 2026-12-10.

---

## Sources

AI builders and agents:

- Replit: [effort-based pricing](https://replit.com/blog/effort-based-pricing), [recap](https://replit.com/blog/effort-based-pricing-recap), [AI billing docs](https://docs.replit.com/billing/ai-billing), [The Register](https://www.theregister.com/2025/09/18/replit_agent3_pricing/)
- Lovable: [credits and usage](https://docs.lovable.dev/introduction/credits-and-usage), [Plan mode](https://docs.lovable.dev/features/plan-mode)
- Bolt: [token efficiency](https://support.bolt.new/best-practices/maximizing-token-efficiency)
- v0: [updated pricing](https://vercel.com/blog/updated-v0-pricing), [community thread](https://community.vercel.com/t/updated-v0-pricing/10612)
- Devin: [usage docs](https://docs.devin.ai/admin/billing/usage), [session limits](https://knowledge.cognition.ai/articles/1715208244-for-people-confused-about-session-credit-limits)
- Cursor: [June 2025 pricing](https://cursor.com/blog/june-2025-pricing), [TechCrunch](https://techcrunch.com/2025/07/07/cursor-apologizes-for-unclear-pricing-changes-that-upset-users/)
- GitHub Copilot: [premium requests](https://docs.github.com/en/billing/concepts/product-billing/github-copilot-premium-requests), [what changed](https://docs.github.com/en/copilot/reference/copilot-billing/request-based-billing-legacy/what-changed-with-billing)
- Claude Code: [costs](https://code.claude.com/docs/en/costs); Claude API: [token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting)
- Windsurf: [pricing post](https://devin.ai/blog/pricing-windsurf)

Research:

- Bai et al., "How Do AI Agents Spend Your Money?": [arXiv 2604.22750](https://arxiv.org/abs/2604.22750)
- Ouyang et al., "TokenCast": [arXiv 2609.35760](https://arxiv.org/abs/2609.35760)
- Romano, Patterson, Candès, "Conformalized Quantile Regression": [arXiv 1905.03222](https://arxiv.org/abs/1905.03222)
- Hu, Gaertig, Dietvorst, time estimates as ranges: [Chicago Booth Review](https://www.chicagobooth.edu/review/late-deliveries-annoy-customers-dont-have-to), [Management Science](https://ideas.repec.org/a/inm/ormnsc/v71y2025i9p7497-7515.html)

Quotes and estimates in other fields:

- Agencies: [1Digital](https://www.1digitalagency.com/web-design-pricing/), [PeoplePerHour offer](https://www.peopleperhour.com/hourlie/convert-your-figma-design-to-a-shopify-theme/1140091), [Clutch package](https://clutch.co/profile/hawk-pixel-digital/ecommerce-package)
- Design-to-code tools: [Locofy vs Builder.io](https://toolquestor.com/vs/locofyai-vs-builderio) (third party)
- Xometry: [how it works](https://www.xometry.com/how-xometry-works/), [instant quoting engine](https://xometry.eu/en/instant-quoting-engine/)
- Translation: [Smartling, word counts and cost estimates](https://help.smartling.com/hc/en-us/articles/1260802347770)
- Infracost: [usage costs](https://infracost.io/usage-file); [AWS Pricing Calculator](https://calculator.aws/)
- Movers: [49 CFR 375.403](https://www.law.cornell.edu/cfr/text/49/375.403)
- Uber: [DeepETA](https://www.uber.com/en-US/blog/deepeta-how-uber-predicts-arrival-times/)
- Estimation: [COCOMO II manual](https://student.cs.uwaterloo.ca/~cs430/CII_modelman2000.0.pdf), [cone of uncertainty](https://www.construx.com/blog/the-cone-of-uncertainty/), [reference class forecasting](https://en.wikipedia.org/wiki/Reference_class_forecasting)

Our own files:

- `build-cost-data.md`, `backtest.py`, `backtest-output.txt` (this folder)
- `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md` (band rule, fix rounds, caps)
- `_deliverables/2026-11-29_ai-cost-research/REPORT.md` (where the tokens go)
- Code read: `server/hosted/quote.ts`, `server/hosted/routes.ts` (`/quote`), `server/factory/intake.ts` (`listRoutes`), `src/factory/ReviewSummary.tsx`, `src/hosted/BudgetDialog.tsx`, `src/hosted/budgetModel.ts`, `server/hosted/billing.ts`, `cloud/src/steps/plan.ts`, `cloud/recipe/steps/inventory.md`, `docs/HOSTED.md`

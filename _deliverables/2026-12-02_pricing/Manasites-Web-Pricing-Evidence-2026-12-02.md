# Manasites web app: the evidence for the prices

Date: 2026-12-02. Review only. No code or doc changed. No build run. No paid AI call. No server access. No git command.

Scope: the web app (app.manasites.com), where our AI engine does the work and the customer pays. The desktop plans ($79 / $199 / $499 a month, the customer's own AI) are out of scope, except for consistency.

Every number has one of four marks:

- **[M] Measured:** read from the usage log of a real build.
- **[R] Replayed:** calculated again from saved data of a real build (for example "the build stops one round earlier").
- **[E] Estimate:** a formula or a judgment built on measured numbers.
- **[A] Assumption:** a number I chose because no data exists. Change it and the result changes.

Words: **kind of page** = one page template (home, product, about). One kind of page is one "page step" of a build. **Band** = one section of a page. **Core steps** = the four setup steps and the wrap-up step of a build. **Check** = the free Playwright compare. **Fix round** = the AI work between two checks.

---

## 0. Short answer

1. **A build costs us $2 to $8 of AI today.** Measured: $2.11 for a 6-kind site (T6) and $7.80 for a 10-kind site (T7). The cost model built on these gives a median of about $2.30 / $4.50 / $7.50 for Small / Medium / Large, and a high case of about $5.80 / $11.10 / $17.20 [E].
2. **The data base is thin: 3 sites, 5 step builds, 2 builds at today's recipe.** No Small site (5 kinds or fewer) was ever built. No Large site was built at today's recipe. The pass rate is known for one build only. These three gaps cost about $22 to $37 of AI to close (caps of $47).
3. **Price by value, not by cost.** A person charges $200 to $2,000 for this job and needs 1 to 3 weeks; an agency charges $3,000 and up. No tool with a public price does the same job. At the recommended prices the AI is 2% to 6% of the price.
4. **Recommended default: Small $99, Medium $199, Large $349, one-time, AI engine included.** Margin after AI, Stripe, the guarantee, free trials and the server: 84% / 89% / 91% at median cost and 79% / 84% / 87% in the high case [E]. A Haiku page switch adds only 1 to 4 points, so it must not change the prices.
5. **Do not sell credits at "AI cost × 2" to the public.** A Medium build would bring in $9 to $22 and keep 13% at median cost. With the guarantee it loses money. Keep the credit packs as a prepaid balance that pays the tier prices.

Three settings must change before any sale: the default budget per build ($10 of credits lets the AI spend only $5), the service's AI limits ($100 a month is about 20 builds), and the free sign-up credit ($5 of credits can pay a whole small site).

---

## 1. The data and its recipe eras

Source: `_deliverables/2026-12-01_fix-round-data/data-after-deepseek/` (8 builds, 2,278 AI calls). I ran read-only scripts on `usage-calls.jsonl` and each build's `steps-build.json`.

**One fact first.** The log holds each call at the price of its day. Two old price errors are inside: the Sonnet cache-read price ($0.20, correct $0.10, fixed 2026-11-29) and the compaction price (fixed 2026-12-01). I priced every call again at today's list rates (`engine/src/models.ts`, checked against the Claude API price list: Sonnet 5.5 $2 / $10, Opus 5.5 $4 / $20, Haiku 5.5 $0.10 / $0.50 per million tokens). The column "today's rates" shows the result.

| # | Build | Kinds of page | Recipe era | Logged | Today's rates |
|---|---|---|---|---|---|
| 1 | Eco Eli | 17 pages planned | One long session | $4.72 | $3.76 |
| 2 | Hearth and Wick (before) | 6 | One long session | $1.68 | $1.41 |
| 3 | Hearth and Wick (after) | 6 | Steps.4, verify steps | $1.85 | $1.85 |
| 4 | 3d furniture | 10 | Steps.5, verify, Opus fix | $19.49 | $18.29 |
| 5 | cinamtic flight | 14 | Steps.5, verify, Opus fix | $13.02 | $12.31 |
| 6 | Hearth and Wick (fix steps test) = **T6** | 6 | Steps.7, verify; new fix planner | $2.11 | $2.11 |
| 7 | 3d furniture (fresh test) = **T7** | 10 | Steps.10, all cuts | $7.80 | $7.80 |
| 8 | Hearth and Wick (DeepSeek pages test) | 6 | Steps.10, pages on DeepSeek | $1.36 | $1.36 |

Which numbers still describe today's app:

| Build | Still valid | Not valid today |
|---|---|---|
| 1, 2 | Nothing | All (old recipe; build 1 stopped at its budget with 0 pages done) |
| 3 | Core steps, page steps | Verify steps ($0.36; removed 2026-12-01) |
| 4, 5 | Page steps, as a rough guide | Totals: steps ran again after a Resume bug ($3.25 and $2.95); Opus fix sessions |
| 6 (T6) | Core steps, page steps, the fix round | Verify steps ($0.36) |
| 7 (T7) | All costs | The scores after round 1 (click-check bug); the Opus round |
| 8 | Core steps | Page steps (DeepSeek does not run customer builds) |

- **Only 3 different sites are in the data:** Hearth and Wick (6 kinds, 15 to 17 bands, about 20 pages with its 10 products), 3d furniture (10 kinds, 104 bands) and cinamtic flight (14 kinds, 129 bands).
- **The reports call Hearth and Wick "7 pages".** By the landing page's rule (6 to 12 kinds of page) it is a Medium site, at the low edge. **No Small site exists in the data.**

---

## 2. Cost benchmarks at today's recipe (question 1)

### 2.1 Is the meter right?

- **T4 [M]:** for 2026-11-28 to 30, the Anthropic Console showed $48.25 and our meter $50.65 (+5.0%).
- **After the three fixes [R]:** the same days give $47.58 (1.4% under the Console). With the cut-off calls that the meter now logs ($0.60), it gives $48.18 (0.1% under). Per day the gap is 0.4% to 1.6%.
- **Not yet done:** nobody compared the meter with the Console on a new day after the fixes. The compaction rule rests on two days. It is not checked for Haiku.
- **For pricing:** add 3% to every AI cost as a safety allowance [A]. At the recommended prices this moves the margin by less than 0.2 points.
- All costs below are list prices. We have no discount and no batch use.

### 2.2 Cost per build stage [M]

All on Sonnet 5.5 unless noted. "n" = sessions that ran once and finished. With fewer than 10 samples I show the highest value, not a p90.

| Stage | n | Median | p90 | Max |
|---|---|---|---|---|
| Getting ready | 4 | $0.06 | — | $0.10 |
| Planning (inventory) | 4 | $0.12 | — | $0.18 |
| Theme setup | 4 | $0.28 | — | $0.32 |
| Store setup | 4 | $0.11 | — | $0.12 |
| Wrap-up (Haiku) | 3 | $0.005 | — | $0.005 |
| **All core steps, per build** | 4 builds | **$0.60** | — | $0.67 |
| **One page step (one kind of page)** | 22 | **$0.24** | **$0.63** | $0.73 |
| Check (no AI) | — | $0 | $0 | $0 |
| One fix step (Sonnet) | 7 | $0.12 | — | $0.29 |
| One fix round (Sonnet) | 3 | $0.40 | — | $0.66 |
| Opus second try | 1 | $1.36 | — | $1.36 |

- **The core steps do not grow with the site:** $0.53, $0.58, $0.61 and $0.67 in four builds of two sites.
- **Page steps are the main cost.** In T7 they are $5.04 of $7.80 (65%).
- **Verify steps are gone.** They cost $0.36 per 6-kind build (44 sessions in the old data, median $0.05; two ran away to $0.42 and $1.14).

### 2.3 Cost per kind of page and per page

**Page steps, by site** (22 clean steps [M]; the last two rows hold steps that ran again):

| Site | Kinds | Bands | Page steps | Per kind | Per band |
|---|---|---|---|---|---|
| Hearth and Wick (after) | 6 | 15 | $0.82 | $0.14 | $0.054 |
| Hearth and Wick (T6) | 6 | 17 | $0.82 | $0.14 | $0.048 |
| 3d furniture (T7) | 10 | 104 | $5.04 | $0.50 | $0.048 |
| 3d furniture (old) | 10 | 103 | $5.62 | $0.56 | $0.055 |
| cinamtic flight (old) | 14 | 129 | $5.26 | $0.38 | $0.041 |

- **A kind of page costs $0.08 to $0.73.** The 22 clean steps: median $0.24, mean $0.30, p90 $0.63, max $0.73.
- **The spread comes from the site, not from luck.** A light kind (1 to 5 bands): $0.08 to $0.25, median $0.12 (12 steps, one site built two times). A rich kind (7 to 14 bands): $0.30 to $0.73, median $0.52 (10 steps, one build).
- **A band costs about $0.048** ($0.041 to $0.055 in 3 sites). The rule of the 2026-12-01 review holds: build stage = $0.60 + $0.048 × bands. It gives $5.59 for T7 (measured $5.66).
- **cinamtic flight** lies between: $0.24 per kind in its last run (which could use files of earlier runs) and $0.38 with all runs counted.

**All-in cost per page, as the reports count pages:**

| Build | AI cost | Per page | Per kind | Mark |
|---|---|---|---|---|
| T6 (7 pages, 6 kinds) | $2.11 | $0.30 | $0.35 | [M] |
| T6 without verify steps | $1.75 | $0.25 | $0.29 | [E] |
| T7 (10 pages, 10 kinds) | $7.80 | $0.78 | $0.78 | [M] |
| T7, stop after round 2 | $6.44 | $0.64 | $0.64 | [R] |
| T7, stop after round 1 | $5.78 | $0.58 | $0.58 | [R] |

### 2.4 Fix rounds

| Round | Mode | Steps | Cost | Result | Mark |
|---|---|---|---|---|---|
| T6 round | Sonnet steps | 3 | $0.40 | 90.7% → 98.4% | [M] |
| T7 round 1 | Sonnet, one session | 1 | $0.12 | 83.4% → 91.4% | [M] |
| T7 round 2 | Sonnet steps | 3 | $0.66 | Score not valid | [M] cost |
| T7 round 3 | Opus, one session | 1 | $1.36 | No file pushed | [M] cost |
| Old rounds (3) | Opus, one session | 1 each | $1.61 to $8.85 | Old recipe | [M], today's rates |

- **A Sonnet round costs $0.12 to $0.66** (3 rounds, 2 builds). A full round was $0.066 per kind of page two times: $0.40 for 6 kinds and $0.66 for 10 kinds. Two points are not a rule; I use it as an estimate.
- **A build needs 1 to 3 rounds** in this data. The loop allows 5 checks, so 4 rounds at most.
- **Fix rounds per build today:** $0.40 (T6) and $2.14 (T7; $0.78 without the Opus round).

### 2.5 Whole builds: measured, replayed, estimated

| Site | Number | AI cost | Mark |
|---|---|---|---|
| 6 kinds, light (T6) | As run | $2.11 | [M] |
| 6 kinds, light | Without verify steps | $1.75 | [E] |
| 10 kinds, rich (T7) | As run | $7.80 | [M] |
| 10 kinds, rich | Stop after round 1 or 2 | $5.78 to $6.44 | [R] |
| 14 kinds (cinamtic flight) | Today's recipe, 2 Sonnet rounds | $5.80 to $7.70 | [E] |
| 17 pages (Eco Eli) | Today's recipe | $8 to $15 | [E] |
| 5 kinds or fewer | — | No build | — |

For comparison, the old recipes at today's rates [M]: 3d furniture $18.29, cinamtic flight $12.31. The cuts lowered a 10-kind build by 57%.

### 2.6 Cost by site size: the model [E]

No tier has enough builds for a real median or p90. So I use one model and two cases, and I check it against the builds that exist.

- **Build attempt** = core $0.60 + kinds × page cost + rounds × kinds × $0.066.
- **Median case:** the middle of the tier (4 / 9 / 16 kinds), $0.30 per kind (the mean of the 22 clean steps), 2 Sonnet fix rounds.
- **High case (my stand-in for p90):** the top of the tier (5 / 12 / 20 kinds), $0.50 per kind (the rich site), 4 fix rounds (the most the loop allows), and one Opus second try at $1.36 (still in the live code).
- **Worst case:** the build stops at its AI cap. I propose the caps in section 6.

| Tier | Kinds of page | Median case | High case | Proposed AI cap |
|---|---|---|---|---|
| Small | Up to 5 | $2.33 | $5.78 | $8 |
| Medium | 6 to 12 | $4.49 | $11.13 | $15 |
| Large | 13 to 20 | $7.51 | $17.24 | $25 |

Check against the data:

| Build | Model says | Real |
|---|---|---|
| T7 (10 kinds, rich) | $8.24 at $0.50 per kind, 4 rounds | $7.80 [M] |
| T6 (6 kinds, light) | $3.19 at $0.30 per kind, 2 rounds | $1.75 to $2.11 |
| cinamtic flight (14 kinds) | $6.65 at $0.30 per kind, 2 rounds | $5.80 to $7.70 [E] |

- The model is on the safe side for light sites and close for rich sites.
- A light Small site (3 to 5 kinds at $0.14) costs about $1.20 to $1.60 [E]. A rich Small site (5 kinds at $0.50) costs about $3.40 to $3.80 [E].

**Bar view of T7 ($7.80) [M]:**

```
Page steps   ████████████████████████████████  $5.04  65%
Fix, Sonnet  █████                             $0.78  10%
Fix, Opus    █████████                         $1.36  17%
Core steps   ████                              $0.61   8%
```

---

## 3. Validation: how sure is each number (question 2)

### 3.1 Confidence per number

| Number | Rests on | Confidence |
|---|---|---|
| Core steps $0.60 | 4 builds, 2 sites | High |
| Light kind of page $0.14 | 12 steps, 1 site | Medium |
| Rich kind of page $0.50 | 10 steps, 1 build | Medium to low |
| Band $0.048 | 3 sites | Medium |
| Sonnet fix step $0.12 | 7 steps, 2 builds | Medium to low |
| Rounds per build (1 to 3) | 2 builds | Low |
| Small-site cost | 0 builds | Low (model only) |
| Large-site cost today | 0 builds at today's recipe | Low |
| Pass rate (92% reached) | 2 builds, 1 valid score | Very low |
| Haiku page cost | 0 builds | Estimate only |
| Meter within about 2% | 3 days, re-calculated | Medium |
| Effect of a big catalog | Largest catalog: 10 products | None |
| Variance of one site | 1 site built 2 times (page steps $0.82 and $0.82) | Low |

**Numbers that rest on one or two builds:** every whole-build cost, every fix-round number, the rich page cost, the pass rate.

### 3.2 Pending changes and what they move

Reference: a 10-kind build like T7 ($7.80).

| Change | State | Moves the cost by | Mark |
|---|---|---|---|
| Check repairs (A1 to A6) | A1 started 2026-12-02 | −$1.40 to −$2.00 | [R] |
| No-Opus rule (B1) | Not built | −$1.36, + up to $0.40 for a Sonnet retry | [M] and cap |
| Haiku pages (tests M1, M1b) | Not run | −$3.90 to −$4.70 | [E] |
| Page types, page slices (on Sonnet) | Not built | −$1.50 to −$2.00 | [E] |
| QA layer 2 (more real findings) | Not built | +$0.20 to +$0.50 | [E] |

- **Check repairs:** a broken click check made T7 run two rounds for nothing. A true score would have stopped the build at $5.78 or $6.44.
- **No-Opus rule:** the only Opus try in the new data started on a wrong signal, reached its context limit and pushed no file.
- **Haiku pages:** the T7 page tokens cost $0.38 at Haiku prices, against $5.04 on Sonnet (same tokens; 14 calls are above the 100,000-token line and cost 5 times). With 3 times the tokens it is about $1.10. The quality is not known. The owner's rule "Sonnet builds every page" stays until M1 and M1b pass and a person has looked at the pages.
- **With Haiku pages the model gives** $1.66 / $2.98 / $4.82 (median case) and $3.13 / $6.67 / $10.72 (high case) [E]. Here I assume page steps at 22% of Sonnet and fix rounds 50% dearer, because a weaker model leaves more findings [A].

### 3.3 What would make a build cost much more

| Cause | Evidence | Size |
|---|---|---|
| Many kinds of page | $0.30 to $0.50 each, plus fix work | Linear; +$0.43 to $0.76 per kind [E] |
| Rich pages (many bands) | $0.048 per band | The richest pages (10 to 14 bands): $0.58 to $0.73 [M] |
| Steps that run again | Old builds: $3.25 and $2.95 lost to a Resume bug (fixed) | 18% to 24% of those builds [M] |
| Failed step tries | T6: 2 failed tries, $0.07. A step may run 2 times | 3% to 100% of one step |
| A wrong check score | T7: $2.02 for two rounds that the factory removed | Up to 4 rounds |
| A site the check cannot read | 5 of the Hearth and Wick pages were "not checked" | No pass; the guarantee pays |
| Opus second try | $1.36 per try, cap $1.50 | Per try [M] |
| A big catalog | Not measured. All product pages share one page step. The check and the fix rounds grow with the product count | Unknown |
| The old one-session recipe | Eco Eli: $3.76 for 0 finished pages | A build that is not on step sessions |
| Haiku above 100,000 tokens | 5 times the price | Only after a Haiku switch |

### 3.4 How the caps protect us today

| Cap | Value today | What it stops |
|---|---|---|
| Budget per build (credits) | $10 default | The AI stops at budget ÷ markup = **$5 of AI** |
| Credit hold | Budget, never more than the free credit | A charge above the hold |
| Fix step: dollars | Sonnet $1.00, Opus $1.50, Haiku $0.50 | A runaway fix session |
| Fix step: context | 100,000 tokens | Long, dear sessions |
| Fix step: turns | 12 + 1.5 × findings, 45 at most (+15 for shared steps) | Loops |
| Build step: turns | Page 36, core 30, wrap-up 20 | Loops. **No dollar cap per build step** |
| Step tries | 2 per step | Endless retries |
| Checks per build | 5 (4 fix rounds) | Endless rounds |
| Stop rules | Goal out of reach; flat Opus round; over $3 per point | Rounds that cannot pay |
| Check guard | Over 20% of pages unreadable: no score, no fix round | Paid rounds on a broken check |
| Service limits | $50 a day, $100 a month (`TODO.md`, 2026-11-29) | A surprise bill |
| Provider limit | $200 a month on the AI provider account (2026-11-29) | The same, second lock |

What the caps do **not** cover today:

1. **The default budget is too low for the product.** $10 of credits is $5 of AI. T7 needed $7.80. Eco Eli stopped at $4.72 with no page done. A Medium or Large build cannot finish on the default.
2. **The service limits are too low for sales.** $100 a month is about 20 Medium builds. At the limit, new builds are refused until the next month.
3. **Two page sessions at once can pass the build cap by one request each** (known, small).
4. **A hold that stays open 48 hours is dropped.** We pay the AI and the customer pays nothing. This needs a dead server, so it is rare.
5. **The click check has no coverage guard yet** (repair A2). Until then a broken click check can still start paid rounds.

---

## 4. Market benchmarks (question 3)

Web research on 2026-12-02. "Page read" = the price was read on the page. "Snippet" = only a search result showed it; treat it as a hint. Sources with dates are in the appendix.

### 4.1 People: freelancers and agencies (real substitutes)

| Offer | Price | Unit | Time | Confidence |
|---|---|---|---|---|
| Figma to Shopify, marketplace (Contra) | From $200 | Project | 1 week | Page read |
| Figma to Shopify 2.0 (Dribbble) | $1,200 | One page template | 2 weeks | Page read |
| Design to Shopify gigs (Fiverr) | From $100 to $200 | Project | 10 days | Snippet |
| Multi-page conversion (Fiverr) | $400 to $600 | Project | 2 weeks | Snippet |
| Full editable theme (Fiverr) | $1,000 to $2,000 | Theme | 2 to 3 weeks | Snippet |
| "Lovable to Shopify" gigs (Fiverr) | Not shown | — | — | Listings exist |
| Fixed offer, 6 templates | $2,000 | Theme | 21 business days | Read 2026-11-25 |
| Average bid, Figma to theme (Freelancer.com) | $481 | Project | — | Read 2026-11-19 |
| Theme edits (Storetasker) | From $475 | Task | 4 days | Secondary source |
| Templates, fixed tiers (one agency) | $799 / $999 / $4,999 | Template tier | — | Snippet |
| Theme-led store launch, agency | $3,000 to $8,000 | Project | Weeks | Page read |
| Custom theme, agency | $5,000 to $30,000 | Theme | 6 to 10 weeks | Page read |
| Bespoke storefront, agency | $10,000 to $35,000+ | Project | 4+ weeks | Page read |

Hourly rates of Shopify theme developers:

| Source | Low | Typical | High |
|---|---|---|---|
| goLance (Oct 2026) | $10 | $15 | $40 |
| Upwork tiers (Jul 2026, secondary) | $15 | $33 | $95 |
| US and Canada (vendor blog, Nov 2026) | $50 | $75 | $150 to $250 |
| Agencies on Clutch (secondary) | $50 | — | $199 |

- **The market sells per project or per template, not per page.** The only public per-template prices are $1,200 (page read) and $799 to $999 (snippet).
- **What a person would charge for our three sizes [E]:** small site $200 to $2,000 (typical $1,000 to $1,500); 10 kinds $800 to $5,000; 20 kinds $2,000 to $10,000. An agency: $3,000 to $50,000. These are the research agent's sums, not published prices.
- **Time:** 1 to 3 weeks from a freelancer, 4 to 10 weeks from an agency. Our build takes about one to two hours.

### 4.2 Tools near this job

| Tool | What the buyer gets | Price | Substitute? |
|---|---|---|---|
| PageFly | Page builder | $24 to $299 a month | Partial |
| GemPages | Page builder | $29 to $199 a month | Partial |
| Shogun | Page builder | $39 to $499 a month (snippet) | Partial |
| Replo | AI page builder | $99 to $499 a month (yearly) | Partial |
| Instant | Sections from Figma or AI | $31 to $199 a month | Partial |
| Shopify Sidekick | AI blocks in a theme | In the Shopify plan | Partial |
| Paid Theme Store theme | A ready theme | $190 to $500 one-time | Partial |
| Lovable + Shopify link | Storefront stays on Lovable | Lovable from $25 a month | Partial (no theme) |
| Fudge | SEO and AI-search service | $29 / $149 / $499 a month | No |
| Bolt, v0, Replit, Base44 | AI site builders | $16 to $30 a month entry | No |
| LitExtension | Moves store data | From $19 a project | No |
| "Lovable Converter" | Paste-code converter | $29 / $99 a month planned | Closest; not verified today |

- **Real substitutes: only people.** I found no tool with a public price that turns an AI-built or React site into a full, editable Shopify theme.
- **Partial substitutes:**
  - Page builders: the buyer builds each page again by hand and pays every month. The pages live in the builder app.
  - A paid theme: a real theme, but not the buyer's design. Most cost $320 to $420 (first page of the store's list).
  - Sidekick: adds blocks to a theme the buyer already has.
  - The Lovable link: the buyer sells without a theme. It replaces the result "sell online", not the native theme.
- **Changed since our 2026-11-25 research:** Fudge was an AI theme-code tool at $79 to $700 a month. Its price page (dated 2026-11-30) now sells an SEO service. It is no longer a price reference for us.
- **Not verified today:** "Lovable Converter" (free beta, $29 and $99 plans planned; read 2026-11-27). Its site gave a connection error on 2026-12-02. It is a paste-code tool, and it is the only low price anchor for "conversion tool".

### 4.3 What the market says about our price

1. The cheapest full theme from a person is about $1,000 to $2,000, with 2 to 3 weeks of waiting.
2. Gig prices "from $100 to $200" exist, but they are starting prices for small jobs.
3. A paid theme at $190 to $500 is what a merchant already expects to pay for a theme.
4. One month of a page builder is $24 to $499.
5. So a one-time price of $99 to $349 sits under every human offer for a full theme, near a paid theme, and far above our cost.
6. **What nobody can tell from public data:** what buyers will pay for this exact job. No public price exists for it.

### 4.4 Payment fees (Stripe, US; page read 2026-12-02)

| Fee | Rate |
|---|---|
| Card, domestic | 2.9% + $0.30 |
| International card | +1.5% |
| Currency conversion | +1% |
| Billing (subscriptions) | +0.7% |
| Tax, basic | +0.5% |
| Managed Payments (Stripe sells for us, handles tax) | +3.5% |
| Dispute | $15 |
| Refund | No fee, but the first fee is not returned |

---

## 5. Pricing options (question 4)

### 5.1 What "margin" means here

Margin = money kept ÷ money collected, per sold site, after these costs:

| Cost | Value | Mark |
|---|---|---|
| AI per build attempt | Section 2.6 | [E] |
| Free re-runs (the guarantee) | 25% of builds run a second time | [A] |
| Builds not charged (the guarantee) | 10% of orders are refunded | [A] |
| Stripe | 3.5% + $0.30 (2.9% + $0.30, and 40% of cards international) | Rate read; share [A] |
| Stripe fee on a refund | Lost | Read |
| Free trials | $5.00 per sold site (5 trials at $1.00 of AI) | [A] |
| Server and domain | $2.50 per sold site ($50 a month ÷ 20 paid builds) | Server $24.49 [M]; volume [A] |

Not in the margin: support time, tax, the owner's work, a second server for more builds at the same time ($28 to $54 a month, project log).

### 5.2 Option A: a price per site, by kinds of page (the landing page model)

Margin at three price sets [E]:

| Prices (S / M / L) | Model | Small | Medium | Large |
|---|---|---|---|---|
| $49 / $99 / $179 | Sonnet, median | 72% | 81% | 85% |
| | Sonnet, high | 62% | 72% | 78% |
| | Haiku, median | 74% | 83% | 88% |
| | Haiku, high | 70% | 78% | 83% |
| **$99 / $199 / $349** | Sonnet, median | **84%** | **89%** | **91%** |
| | Sonnet, high | **79%** | **84%** | **87%** |
| | Haiku, median | 85% | 90% | 92% |
| | Haiku, high | 83% | 87% | 89% |
| $149 / $299 / $499 | Sonnet, median | 88% | 91% | 92% |
| | Sonnet, high | 85% | 88% | 90% |
| | Haiku, median | 89% | 92% | 93% |
| | Haiku, high | 87% | 90% | 91% |

- **For:** the customer sees one price before the work begins (the landing page's own headline). The margin does not depend on the meter. Free fix rounds and re-runs are easy to promise.
- **Against:** it needs new code. Today the app charges AI cost × markup; no per-site checkout exists. The size must be known before payment, so the "Planning" step must run first (about $0.20 of AI per quote [M]).
- **The AI is 2% of the price at median and 5% to 6% in the high case.** The other costs (Stripe, trials, server, refunds) are larger than the AI.

### 5.3 Option B: credit packs (today's code: charge = AI cost × markup)

Catalog today (proposal in `docs/launch-setup/08-stripe.md`): Starter $99 → $100 of credits, Growth $299 → $330, Agency $899 → $1,080.

What one build costs the customer, by markup [E]:

| Markup | Small | Medium | Large |
|---|---|---|---|
| ×2 (today) | $5 to $12 | $9 to $22 | $15 to $34 |
| ×5 | $12 to $29 | $22 to $56 | $38 to $86 |
| ×10 | $23 to $58 | $45 to $111 | $75 to $172 |
| ×20 (the code's limit) | $47 to $116 | $90 to $223 | $150 to $345 |

Margin of a Medium build, Starter pack [E]:

| Markup | Median cost | High cost | Median, with the guarantee |
|---|---|---|---|
| ×2 | 13% | 29% | −11% |
| ×3 | 39% | 50% | 23% |
| ×5 | 60% | 66% | 50% |
| ×10 | 75% | 79% | 70% |
| ×20 | 83% | 85% | 80% |

- **For:** it is built. Every cost rise passes to the customer.
- **Against:**
  - The customer does not know the price before the build. That breaks the page's promise.
  - At ×2 a median Medium build earns $4.40 above its AI cost. Stripe, the server share and the trial share take $3.29 of that. With the guarantee (re-runs and refunds) the build loses $0.90.
  - The margin percent is almost the same on Sonnet and on Haiku. But a Haiku switch would cut the **revenue** per build by 30% to 40%, because the charge follows the cost.
  - The Cloud accepts a markup of 1 to 20 only (`cloud/src/config.ts`). Even at ×20, a median Medium build brings $90, less than half of the $199 tier price.
  - A meter error becomes a wrong charge.

### 5.4 Option C: a subscription with AI included

Examples [A]. "Typical use" = 1 / 2 / 5 Medium sites a month. "Full use" = every included site is Large, at high cost.

| Plan | Typical use | Full use | Haiku (typical / full) | Full use is worth |
|---|---|---|---|---|
| $99 a month, 1 site | 82% | 66% | 84% / 74% | $349 |
| $249 a month, 3 sites | 87% | 65% | 89% / 75% | $1,047 |
| $599 a month, 10 sites | 88% | 55% | 90% / 68% | $3,490 |

- **For:** steady income from people who build every month.
- **Against:**
  - A merchant converts one site and cancels. The plan then sells three Large sites for $249 in place of $1,047.
  - It competes with the desktop plans, which are the subscription for agencies.
  - Renewals, failed payments and cancelling need more billing code and a customer portal (open in `TODO.md`).
  - Stripe Billing adds 0.7%.

### 5.5 Option D: a mix. Per-site prices, plus prepaid packs that pay them

The public price is the per-site tier. A buyer of several sites buys a pack; its credits pay the tier prices at face value.

| Pack | You pay | You get | It pays for | A Medium site costs | Margin, Medium (median / high) |
|---|---|---|---|---|---|
| No pack | — | — | — | $199 | 89% / 84% |
| Starter | $99 | $100 | 1 Small | — | As "no pack" |
| Growth | $299 | $330 | 1 Medium + 1 Small | $180 | 90% / 85% |
| Agency | $899 | $1,080 | 5 Medium, or 3 Large | $166 | 90% / 84% |

- **For:** one clear price for the one-time buyer, a volume price for the repeat buyer, and the pack numbers that are in the Stripe setup already. The credit ledger and the pack checkout exist.
- **Against:** the per-site charge is still new code (the same work as option A).
- The Growth and Agency margins are not lower than "no pack" in my sums, because I count $1 of free trials per site for a repeat buyer, not $5 [A].

---

## 6. Recommendation (question 5)

### 6.1 Default prices

| Size | Kinds of page | Price | AI cap per build attempt |
|---|---|---|---|
| Small | Up to 5 | **$99** | $8 |
| Medium | 6 to 12 | **$199** | $15 |
| Large | 13 to 20 | **$349** | $25 |
| Bigger | 21 to 40 | $349 + $15 per kind above 20 | $25 + $1.50 per kind above 20 |
| Quote | Over 40 kinds, or over 50 products | By hand, after a free plan step | Set with the quote |

One-time, per site, AI engine included. US dollars; taxes may apply.

Why these numbers:

1. **Value:** each price is far under the cheapest full theme from a person ($1,000 to $2,000) and near a paid theme ($190 to $500).
2. **Cost:** each price is 43 to 46 times the median AI cost, 17 to 20 times the high case, and 12 to 14 times the cap. A build can hit its cap two times and the sale still keeps 72% to 80%.
3. **Consistency:** one Small site costs about one month of desktop Solo ($79 plus the customer's own AI). So the web price does not undercut the desktop plans, and a person with a site every month moves to desktop.
4. **Room for what I cannot measure:** support time, a low pass rate at the start, and few sales in the first months.

Why not lower ($49 / $99 / $179): the Small margin falls to 62% to 72%, and a Small sale then leaves about $30 to pay for support. Why not higher ($149 / $299 / $499, the proposal of 2026-11-25): the margin gains only 2 to 4 points; that proposal came from AI costs of $12 to $85 a build, which are now $2 to $17. It stays a valid choice if the owner wants a premium position. No demand data exists for either choice.

### 6.2 What else I advise

1. **Model: option D.** Per-site prices on the page; the three packs as prepaid balance "for several sites"; no web subscription at launch.
2. **The extra-kind price ($15):** an extra kind costs us $0.43 (median) to $0.76 (high) [E]. Above 40 kinds no build exists, so quote by hand.
3. **The catalog rule (over 50 products: quote) is an assumption.** The largest catalog in the data has 10 products. Test V8 sets the real line.
4. **Re-run and refund rule:**
   - The build is charged when it reaches 92% on our check.
   - Under 92%, or no valid score: one free re-run.
   - Still under 92%: the customer chooses. Keep the theme and pay, or get a full refund; with a refund the theme download is turned off.
   - Automatic fix rounds are inside the price, up to the AI cap. Each later "Fix differences" round: free while the cap has room, then $9 a round [A] (a round costs us $0.12 to $0.66 [M]).
5. **Keep the guarantee line hidden** (`guarantee.show: false`) until 8 of 10 builds at today's recipe pass the repaired check [A]. Today one build has a valid pass.
6. **Free sign-up: a free plan and first page, not $5 of credits.** At markup ×2, $5 of credits is $2.50 of AI. A light 6-kind site costs $1.75. So the free credit can pay a whole small site. Give $3 of credits at ×2 ($1.50 of AI: core steps $0.60 plus one page), once per person (that rule is built).
7. **Raise the two limits before the first sale:** the budget per build becomes the tier's AI cap, and the service limits become about 30 builds × the high-case cost.
8. **Do not lower the prices after a Haiku switch.** It moves the margin by 1 to 4 points only. Use it as a safety margin.
9. **Add a card statement name and one line "taxes may apply"** as planned; Managed Payments (if chosen) lowers every margin here by about 4 points.

### 6.3 Margin table for the recommended prices [E]

| Case | Small $99 | Medium $199 | Large $349 |
|---|---|---|---|
| AI cost, median / high | $2.33 / $5.78 | $4.49 / $11.13 | $7.51 / $17.24 |
| **Sonnet today, median cost** | **84%** | **89%** | **91%** |
| **Sonnet today, high cost (p90 case)** | **79%** | **84%** | **87%** |
| Haiku pages, median cost | 85% | 90% | 92% |
| Haiku pages, high cost | 83% | 87% | 89% |
| Kept per sold site, median | $75 | $159 | $285 |
| AI only (no other cost), median / high | 98% / 94% | 98% / 94% | 98% / 95% |
| Bad guarantee year (50% re-run, 25% refund), median / high | 80% / 73% | 86% / 79% | 88% / 82% |
| Slow start (5 sales a month, 10 trials per sale), median / high | 70% / 65% | 82% / 77% | 87% / 83% |
| Cap hit on the build and on the re-run, then charged | 72% | 78% | 80% |
| The same, then refunded: loss per order | $27 | $45 | $70 |

### 6.4 Risks and how the caps cover them

| Risk | Cover | Open gap |
|---|---|---|
| A build costs far more than the model | Tier AI cap ($8 / $15 / $25) | Build steps have no dollar cap of their own |
| A site is larger than its tier | Size is counted in the Planning step, before payment | The count is the AI's; check it on 10 real sites |
| Fix rounds that cannot pay | Stop rules, 5 checks, step caps | Click-check guard (A2) not built |
| Many refunds | Charge on pass; one free re-run | Pass rate not measured |
| A refunded customer keeps the theme | Turn the download off on refund | Not built; a connected store already holds the draft |
| Free trials are farmed | Once per person (email key) | New email addresses; watch trial cost per sale |
| The meter is wrong | Per-site price does not use the meter for the charge | Caps still use it; compare with the Console monthly |
| The service stops selling | Raise the daily and monthly limits | Someone must watch them |
| A price change at the AI provider | 12 to 14 times head room over the cap | None needed |
| Big catalog | Quote rule | Line not measured |
| Card disputes | $15 each; clear check score as proof | Rate unknown |

---

## 7. What to validate before launch (question 6)

Cheapest first. Every paid test is an owner build on our own test sites and a build store. No customer credit is used.

| # | Test | AI cost | Cap | What result changes the prices |
|---|---|---|---|---|
| V1 | Repaired check on the T7 draft (F1, F2, F5 of the 2026-12-01 plan) | $0 | $0 | Under 92%: pass rate is 1 of 2. Keep the guarantee hidden; plan with 50% re-runs |
| V2 | Meter against the Console, one full day after the fixes | $0 | $0 | Gap over 3%: add it to all costs; fix before selling packs |
| V3 | Count kinds of page and bands on 10 to 20 real AI-built sites, by hand | $0 | $0 | Most sites over 12 kinds, or over 10 bands a page: move the tier lines or the Large price |
| V4 | M1: Haiku pages, Hearth and Wick | about $0.70 | $1.00 | Pass: the Haiku rows apply after V9. Fail: the Sonnet rows stay |
| V5 | A Small site (3 to 5 kinds), today's recipe | $1.20 to $3.80 | $5 | Over $4, or the cap is hit: the Small model is too low; raise the Small cap or price. First Small data point |
| V6 | T7 again after the check repairs and the no-Opus rule | $5.80 to $6.40 | $8 | Over $8, or under 92%: keep the high case as the plan case |
| V7 | A Large site (14 kinds, the cinamtic flight source), fresh | $5.80 to $7.70 | $12 | Over $12: raise the Large cap and price, or split Large |
| V8 | A store site with 100+ products | Unknown | $5 | Sets the catalog line of the quote rule; a cost over $5 means a catalog surcharge |
| V9 | M1b: Haiku pages, 3d furniture (only if V4 passes) | $2 to $3 | $3 | Pass and the pages look right: Haiku may build customer pages |
| V10 | Guarantee dry run: 5 builds on sites not used before (`_qa/e2e-sites` 2, 3, 4 and two more) | $15 to $25 | $30 | Fewer than 4 of 5 pass: no guarantee at launch |
| V11 | Price test: show "$99 / $199 / $349" to 5 to 10 target buyers, or count clicks on a price page | $0 | $0 | Most say "too dear" or nobody clicks: test $79 / $149 / $249 |

- **Paid total: caps of $64, expected $33 to $52** (with V8 at $2 to $5 [A]). V4 is in the 2026-12-01 plan already ($1.00).
- **The three that matter most for the prices:** V5 (no Small data), V7 (no Large data at today's recipe), V10 (the pass rate). Together: caps of $47.
- V6 doubles as the first measure of variance: the same site, built two times.

### What to watch after launch

| Metric | Where | Threshold | Action |
|---|---|---|---|
| AI cost per build, by tier (median, p90) | Usage page | Median over 2 × the model ($4.70 / $9 / $15) in 10 builds | Review the tier price and cap |
| Builds that stop at the AI cap | Usage page | Over 10% | Cap or tier line is wrong |
| Pass at the first run (92%) | Build list | Under 70% | Stop the guarantee; fix before more sales |
| Free re-runs | Build list | Over 35% | Plan with the "bad year" row |
| Refunds | Stripe | Over 15% of orders | The same, and look at the cause |
| Trial AI per sold site | Usage page ÷ sales | Over $15 | Lower the free credit |
| Margin per tier, monthly | Usage page | Under 70% | Price review |
| Meter against the Console | Monthly | Gap over 3% | Fix the meter |
| Quotes that become sales | App data | Over 40%: price may be low. Under 5%: price may be high [A] | Test a price step |
| Share of Small / Medium / Large / quote | App data | Over 30% quotes | Add a tier above Large |
| Support time per sold site | Owner's count | Over 30 minutes | Add it to the cost; fix the cause |
| Disputes | Stripe | Over 0.5% of orders | Check the checkout text and statement name |
| Service AI limit reached | Usage page | Any day | Raise the limit |

---

## 8. Decision cards for the owner (question 7)

**Card 1. The price model.**
- Fact: at "AI cost × 2" a Medium build brings $9 to $22 and keeps 13%; with the guarantee it loses money. No per-site checkout exists yet.
- Option A: a price per site by kinds of page, plus prepaid packs that pay those prices.
- Option B: credits at a higher markup (×10 to ×20). No price before the build.
- Option C: a web subscription.
- **Default: A.** Cost: new billing code (charge a fixed tier price on pass; plan step before payment).

**Card 2. The three prices.**
- Fact: margin after all counted costs is 79% to 91% at $99 / $199 / $349.
- Option A: $99 / $199 / $349.
- Option B: $149 / $299 / $499 (premium; +2 to 4 points).
- Option C: $49 / $99 / $179 (entry; Small falls to 62% to 72%).
- **Default: A.** No demand data exists; V11 tests it for $0.

**Card 3. The AI cap per build.**
- Fact: today's default lets the AI spend $5. T7 needed $7.80.
- Option A: $8 / $15 / $25 by tier.
- Option B: one cap of $25 for all.
- **Default: A.** Review after V5 to V7.

**Card 4. The guarantee ("free re-run or no charge").**
- Fact: one build has a valid pass. The T7 score is not valid.
- Option A: keep it hidden until 8 of 10 builds pass; then "one free re-run, then your choice: keep and pay, or refund".
- Option B: show it at launch.
- **Default: A.** V10 costs $30 at most.

**Card 5. The free sign-up credit.**
- Fact: $5 of credits at ×2 is $2.50 of AI. A light 6-kind site costs $1.75.
- Option A: $3 of credits ($1.50 of AI): the plan and the first page, once per person.
- Option B: $5 of credits, as planned.
- Option C: no free credit; a free price quote only ($0.20 of AI).
- **Default: A.**

**Card 6. Sites above 20 kinds of page, and big catalogs.**
- Fact: an extra kind costs us $0.43 to $0.76. No build above 14 kinds or 10 products exists at today's recipe.
- Option A: $15 per kind above 20, up to 40; a quote above 40 kinds or 50 products.
- Option B: always quote above 20.
- **Default: A.** V8 sets the catalog line.

**Card 7. The credit packs.**
- Fact: Starter $99 → $100, Growth $299 → $330, Agency $899 → $1,080 are in the Stripe setup doc.
- Option A: keep them as prepaid balance for several sites, spent at the tier prices.
- Option B: drop them at launch; sell single sites only.
- **Default: A.** Never use the catalog key "agency" for the desktop plan.

**Card 8. A web subscription.**
- Fact: a merchant converts one site. The desktop plans are the monthly offer.
- Option A: none at launch. Look again when 20% of buyers come back for a second site [A].
- Option B: a $249 plan with 3 sites a month.
- **Default: A.**

**Card 9. The validation budget.**
- Fact: no Small build, no Large build at today's recipe, no measured pass rate.
- Option A: run V1 to V11: caps of $64 of AI.
- Option B: run only V5, V7, V10: caps of $47.
- Option C: publish now and learn from the first customers.
- **Default: A.** Each paid test needs your go-ahead at its start.

**Card 10. When the prices go on the page.**
- Option A: after V5, V7 and V10, with the per-site charge built.
- Option B: now, as "from $99", with "Start free" until the checkout is ready.
- **Default: A.** B is safe only if the page makes no guarantee promise.

**Card 11. After a Haiku switch.**
- Fact: it lowers the cost by $0.70 to $6.50 a build and the margin rises 1 to 4 points.
- Option A: keep the prices; keep the gain as safety.
- Option B: lower the prices.
- **Default: A.**

**Card 12. The two limits.**
- Fact: budget per build $10 of credits; service limits $50 a day and $100 a month.
- Option A: before the first sale, set the budget from the tier cap and the service limits to about 30 builds × the high-case cost (about $350 a month), and the provider limit above that.
- Option B: leave them and raise them by hand.
- **Default: A.** This is a money setting: your OK first.

---

## 9. What I am not sure about

- **The model's two inputs** ($0.30 and $0.50 per kind of page) come from 3 sites. A fourth site can move them.
- **The "high case" is not a measured p90.** No tier has enough builds for one.
- **Fix cost per kind ($0.066)** rests on two rounds that gave the same number. That can be chance.
- **The pass rate.** One valid pass (T6). T7 awaits the repaired check. Old builds failed for reasons that are fixed, so they do not predict it.
- **Small sites.** No build. The $2.33 is the model only.
- **Trials per sale, refund rate, sales per month, international share:** assumptions. The "slow start" and "bad year" rows show their weight.
- **Support time** is not in any margin.
- **Demand at any price.** No public price exists for this job, and I spoke to no buyer.
- **Market prices from Fiverr** are search snippets; the pages refused to load. Agency ranges come from vendor blogs.
- **"Lovable Converter"** could not be opened today.
- **The live value of the free sign-up credit** is an admin setting on the server; I did not look.
- **Haiku page quality.** Only its price is known.

---

## Appendix A: how the numbers were made

- **Today's rates:** every line of `usage-calls.jsonl` priced again: input, output, cache read, cache write per model; compaction cache writes at the cache-read rate; Haiku at 5 times above 100,000 prompt tokens.
- **Clean page steps (n = 22):** the page sessions of builds 3, 6 and 7, where each kind of page ran once.
- **Core steps (n = 4 builds):** builds 3, 6, 7 and 8. For build 6 the finished try of each step; its two failed tries cost $0.07.
- **Kinds and bands:** `steps-build.json` → `pages[]` of each build.
- **Steps that ran again:** sessions of builds 4 and 5 that started before the build's last start time.
- **Meter after the fixes:** $50.65 − $1.88 − $0.29 (compaction) − $0.90 (old price) = $47.58; + $0.60 (cut-off calls) = $48.18; Console $48.25.
- **Tier model:** 0.60 + k × c + r × k × 0.066 (+ 1.36 in the high case). Median: k = 4 / 9 / 16, c = 0.30, r = 2. High: k = 5 / 12 / 20, c = 0.50, r = 4. Haiku: c × 0.22, fix × 1.5, no Opus.
- **Margin per sold site:** (P × (1 − n) − (0.035 P + 0.30) − AI × (1 + r) − 5.00 − 2.50) ÷ (P × (1 − n)), with n = 10%, r = 25%.
- **Credit option:** revenue = AI × markup × pack price ÷ pack credits; trials spread over the builds of one pack.
- **Subscription examples:** Stripe 4.2% + $0.30; 25% re-runs; $2.50 server per site; $5 trials per month.
- **Billing facts:** `server/hosted/billing.ts` (hold = budget, engine cap = hold ÷ markup, charge = engine cost × markup, never above the hold), `cloud/src/config.ts` (markup default 2, range 1 to 20; sign-up credit default 0), `server/factory/fix-steps.ts` (step caps), `cloud/src/steps/plan.ts` (2 tries), `docs/HOSTED.md`, `docs/launch-setup/04-server.md` (server $24.49 a month), `docs/launch-setup/08-stripe.md` (packs).
- **Scripts:** kept outside the project (session scratch folder). They read files only.

## Appendix B: sources

Cost data (project files):

- `_deliverables/2026-12-01_fix-round-data/data-after-deepseek/` (`usage-calls.jsonl`, `stages.csv`, `rounds.csv`, `steps.csv`, `README.md`, each build's `steps-build.json`)
- `_deliverables/2026-12-01_fix-round-data/Manasites-Cost-Cut-Results-2026-12-01.md` (T6, T7, T4, DeepSeek; corrections of 2026-12-02)
- `_deliverables/2026-12-01_fix-round-data/Manasites-Next-Plan-After-Tests-2026-12-01.md` (replays, Haiku estimate, tests M1, F1 to F6)
- `_deliverables/2026-11-25_monetization-research/REPORT.md` and `_deliverables/2026-11-27_desktop-pricing/REPORT.md` (earlier market reads, marked with their dates above)
- `docs/PROJECT-LOG.md`, `TODO.md` (owner decisions, server cost, limits)

Market, read 2026-12-02 unless a date is given. "Agent" = read by a research agent in this session; I did not open the page myself.

| Source | What | Confidence |
|---|---|---|
| stripe.com/pricing | All Stripe fees | Page read (agent and me) |
| fudge.ai/pricing (page dated 2026-11-30) | $29 / $149 / $499, SEO service | Page read (agent and me) |
| contra.com/s/EEbg3Fce-figma-to-shopify-theme-development | From $200 | Page read (agent) |
| dribbble.com/services/263660-Figma-to-Shopify-Development | $1,200 per template | Page read (agent) |
| Fiverr gig listings, "Figma to Shopify", "Lovable to Shopify" | $100 to $2,000; listings exist | Snippets only |
| golance.com/hiring/best-freelance-shopify-developers-hourly-rate (Oct 2026) | Hourly rates | Page read (agent) |
| cleancommit.io/blog/shopify-experts-costs/ (2026-11-13) | Hourly, custom theme $5,000 to $30,000 | Page read (agent); vendor blog |
| outerboxdesign.com/web-design-articles/shopify-website-design-pricing | Agency ranges | Page read (agent); vendor blog |
| getdevdone.com/blog/?p=12956 | $3,000 to $8,000; $10,000 to $35,000+ | Page read (agent); vendor blog |
| webinopoly.com/blogs/news/how-much-does-a-shopify-agency-cost | From $1,500 | Page read (agent) |
| dev.to article on Shopify expert rates (rates checked Jul 2026) | Upwork tiers, Clutch, Storetasker | Secondary source |
| clutch.co agency package page | $799 / $999 / $4,999 | Snippet only |
| apps.shopify.com/pagefly | $24 to $299 a month | Page read (agent) |
| gempages.net/pricing | $29 to $199 a month | Page read (agent) |
| apps.shopify.com/shogun | $39 to $499 a month | Snippet only |
| replo.app/pricing | $99 to $499 a month, yearly | Page read (agent) |
| instant.so/pricing | $31 to $199 a month | Page read (agent) |
| changelog.shopify.com/posts/ai-block-generation-for-all-theme-store-themes (2025-12-10) | Sidekick blocks on all plans | Page read (agent) |
| themes.shopify.com/themes?price=paid | $190 to $500, first page of results | Page read (agent) |
| docs.lovable.dev/integrations/shopify | Storefront stays on Lovable | Page read (agent) |
| lovable.dev/pricing | From $25 a month | Snippet only |
| bolt.new/pricing, v0.app/pricing, replit.com/pricing, base44.com/pricing | Entry plans $16 to $30 a month | Page read (agent) |
| litextension.com/pricing | From $19 a project | Page read (agent) |
| lovableconverter.com/pricing | $29 / $99 planned (read 2026-11-27) | Not reachable 2026-12-02 |
| Freelancer.com average bid $481; fixed offer $2,000 | Earlier internal research, 2026-11-19 and 2026-11-25 | Not read again |

Not found: any gig or tool with a public price for "React or AI-built site to a full Shopify theme"; any per-page price list; current rates on Toptal, Arc and Codeable.

## Lines for `TODO.md` (I did not edit it; this review is read only)

- You: decision cards 1 to 12 of `_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md`.
- You: go-ahead for the paid validation builds V5 (cap $5), V6 ($8), V7 ($12), V8 ($5), V10 ($30); V4 = M1 ($1) and V9 = M1b ($3) are in the 2026-12-01 plan.
- Claude (after card 1): per-site charge on pass, plan step before payment, tier AI caps as the build budget, download off on refund.
- Claude: V1 (repaired check on the T7 draft), V2 (meter against the Console after the fixes, with the owner), V3 (kinds of page on 10 to 20 real sites).
- You: raise the budget per build and the service AI limits before the first sale (card 12); set the free sign-up credit (card 5).

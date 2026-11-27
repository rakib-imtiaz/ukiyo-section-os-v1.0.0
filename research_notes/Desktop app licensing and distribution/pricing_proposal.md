# Pricing proposal v2 (coordinator's decision, 2026-11-19; replaces v1; the owner can change it later)

Based on:
- `internal_costs_and_codebase.md` and the cost model below (real build costs);
- `pricing_benchmarks.md` (tools);
- `freelance_rates.md` (what people pay humans today).

These are the numbers for the landing page.

## 1. What a build really costs us (AI only, API rates)

These come from the desktop app's usage log, which records one entry per session with tokens per model. Each build below is a single run (checked by grouping sessions into runs).

| Build | Date | Time | Page types (routes) | Build | Fix rounds | Total | Cache-read share |
|---|---|---|---|---|---|---|---|
| eco ELI | 2026-09-27 | — | small | $14.24 | $1.14 | $15.38 | 32% |
| ECO ELI | 2026-09-28 | — | small | $10.86 | $0 | $10.86 | 57% |
| ECo eli | 2026-09-29 | — | small | $15.51 | $0.87 | $16.37 | 45% |
| eco eli | 2026-10-13 | 59 min | 16 (24) | $85.03 | $0 | $85.03 | 50% |
| Find a spring | 2026-10-27 | 135 min | 16 (47), 2,418 records | $75.87 | $0 | $75.87 | 53% |
| Fire Breath Media | 2026-11-09 | 86 min | about 9 (9) | $32.22 | $1.86 | $34.08 | 44% |

**Reading the table:**
- With the current recipe, which checks every page closely, a build costs about **$4–5 of AI per page type** on today's Opus-heavy mix. The September builds were cheaper because the recipe checked less then.
- Fix rounds are cheap: $1–2 each. Checks use no AI.
- **Planned web mix** (Sonnet 5.5 builds the pages, Opus only for fixes): costs fall about 20–25%. Cache reads cost the same $0.20/MTok on Opus and Sonnet:
  - $10.86 → $8.51;
  - $34.08 → $25.39;
  - $75.87 → $60.17;
  - $85.03 → $65.93.
- **With the engine fixes from the stuck-builds plan** (no personal MCP tools in builds, no repeated wake-ups; assumed −35% cache reads): about $6–51 per build.

**Cost guide used for pricing** (planned web mix, before the engine fixes, rounded up for safety):

| Size | Page types | Our AI cost |
|---|---|---|
| Small | up to 5 | about $12–25 |
| Medium | 6–12 | about $28–50 |
| Large | 13+ or big catalogs/data | about $55–85 |

## 2. What the customer pays without Vibeport (freelance_rates.md, pricing_benchmarks.md)

- **Cheap marketplace jobs:** Freelancer.com Figma-to-theme post, average bid $481; PeoplePerHour 2-page offer $370 (about $185/page); Fiverr 5-page Liquid theme $1,100 and 21 days. Expect $200–1,500 per theme, from days to weeks.
- **Freelancers:** custom theme $3,000–6,000 (Storetasker); $2,000–8,000 to customize (Blackbelt, May 2026).
- **Agencies:** $15,000–35,000 for a custom theme (Storetasker, Blackbelt).
- **Tools the buyer already pays for:** Claude Pro $20 / Max $100–200; page builders $23–499 a month (PageFly $99, Replo $99–499); Cursor $30–200.

## 3. Pricing principles

1. **Web: charge for what a build uses, at a fixed markup.**
   - Credits taken = AI cost × markup, capped by "Budget per build". We never lose money on a build, whatever it uses.
   - If Anthropic changes prices, the rates in `engine/src/models.ts` change and charges follow.
   - Raise the markup from ×2 to **×3**. That is still 70–95% below even cheap marketplace prices, and it leaves room for retries, failed builds and support.
2. **Desktop: sell the software, not tokens.** The customer's Claude plan pays for the AI, so we have no token exposure, and pricing is by seat.
3. **Agencies first.** Big packs and multi-seat plans get the best rates, so an agency that resells a build keeps most of the client price.
4. **Review every month** with the owner's Usage page CSV and `scripts/hosted/cost-report.mjs`.
   - As the engine gets more efficient, either keep the markup (customers pay less per build) or keep the prices (more margin).
   - Decide per month, from data.

## 4. Recommended packages

### Vibeport Desktop (your own Claude plan pays for the AI)

| Plan | Monthly | Yearly (20% off) | Includes |
|---|---|---|---|
| Free trial | $0 for 7 days | — | 1 build, 1 computer, no card; one per email and per computer |
| Solo | $79 | $63/month ($756/year) | 1 computer, unlimited builds (your Claude plan's limits apply), every feature |
| Studio | $199 | $159/month ($1,908/year) | 3 computers on one account, for agencies and freelancers |

Plus a Claude Pro or Max plan from Anthropic, paid to Anthropic. Large sites work best on Max.

### Vibeport on the web (we run the AI; credits never expire)

**Per-build guide at ×3** (planned web mix; estimates from our test builds):
- **Small site** (up to 5 page types): about $40–75 of credits.
- **Medium site** (6–12 page types): about $85–150.
- **Large site** (13+ page types, or a big catalog): about $165–255.

| Pack | Price | Credits | About |
|---|---|---|---|
| Starter | $99 | $100 | 1–2 small sites |
| Growth | $299 | $330 (+10%) | 4–8 small or 2–3 medium sites |
| Agency | $899 | $1,080 (+20%) | 14–27 small or 4–6 large sites |

## 5. Profit check

**Web, at ×3:**
- AI is a third of the credits taken.
- Payment fees are about 3.5% + 2.9% + 30¢ (Stripe Managed Payments), or about 7–8% on a $99–899 pack.
- Gross margin is therefore about 59–60% of pack revenue, before the pack bonus:
  - Growth pack: $299 revenue; $330 of credits ≈ $110 AI; fees ≈ $20 → profit ≈ $169 (57%).
  - Agency pack: $899 revenue; $1,080 of credits ≈ $360 AI; fees ≈ $65 → profit ≈ $474 (53%).

**Desktop:**
- Solo $79: fees ≈ $5.7 → ≈ $73 a month per seat.
- Studio $199: fees ≈ $13 → ≈ $186 a month.
- Fixed costs are about $50 a month in total:
  - VPS;
  - Windows signing (about $10/month);
  - Apple Developer ($99/year);
  - email;
  - domain.

  One subscriber covers them.

**Agency resale example:**
- An agency charges a client $1,500, the low end of the freelance market, for a medium site.
- It pays about $85–150 in web credits, or a share of $199 + $200 (Studio + Claude Max) on desktop.
- It keeps about 90% of the client price, and delivers in hours instead of weeks.

## 6. What must change in the app (not on the landing page)

1. **Markup ×2 → ×3:** a server setting in the web app, which needs a deploy.
2. **Default "Budget per build" $10 → about $75:** raised per size once the planning step can tell the size.
3. **Next: "quote before you build".** The cheap planning step measures the site and shows the credit estimate (or a fixed price per size) before any page is built. Agencies can then quote their clients. Recommended as the next billing feature.
4. **Desktop entitlement:** fix the gap where a web account can sign in to the desktop app (see `internal_costs_and_codebase.md`). Add plans `desktop_solo` and `desktop_studio` (3 seats) and a self-serve 7-day trial (1 build).
5. **Payments:** Stripe (Managed Payments as merchant of record, if the account qualifies) instead of Lemon Squeezy, which shuts down 2027-03-31.

# 07 — Cost tracking (built 2026-10-20)

Every AI call the web version makes is recorded with what it cost and what it was for, and the owner
can see all of it on one page.

## Where to see it

**https://app.getvibeport.com/#usage**: a **Usage** item appears in the menu for owner accounts only
(`THEMEBOT_ADMIN_EMAILS` on the server). Everyone else gets "not found".

| On the page | What it shows |
|---|---|
| Today / This month | AI cost so far, number of AI calls, and how close you are to the spend limit |
| Charged to customers | Credits taken for build runs in the chosen range (AI cost × markup) |
| Margin | Charged minus AI cost |
| AI cost per day | Bar chart: builds (blue) and internal calls (orange); hover a day for details |
| Builds | Per build: customer, status, runs, AI cost, charged, margin, and which models and steps (build, fix rounds, store setup) the money went to |
| By AI model | Calls, input / output / cache tokens and cost per model |
| By customer | Runs, AI cost, charged and margin per customer account |
| Internal AI calls | AI used outside any customer build (service checks, maintenance, tests) |
| Spend limits | Daily and monthly limits for the whole service; change them here |
| CSV | Every single AI call in the range: time, build, purpose, model, tokens, cost |

Ranges: 7 days, 30 days, 90 days, this month. All days are UTC.

## Where the numbers come from

1. **Every AI response** that ThemeBot Engine gets is priced from its token counts at Anthropic's list
   prices and written as one line to the server's AI usage log, tagged with its build, step and
   model. Path: `/var/lib/vibeport-app/builds/.factory/ai-usage.jsonl`. A session that belongs to no
   build is tagged "internal".
2. **Every build run** is also recorded in the Cloud: what was held, the real AI cost, what was
   charged, and the margin (Cloud database, `credit_holds.engine_micros`). Runs settled before
   2026-10-20 have no AI cost recorded; the page counts them separately and leaves them out of the
   margin.
3. **The Anthropic console** (console.anthropic.com → Usage / Cost) stays the final bill. Our numbers
   are calculated from list prices and should match it closely. A one-click reconciliation against the
   console can be added if we create an Anthropic admin key.

## Spend limits (protection against surprise bills)

- **Starting values:** $20 per day and $100 per month across all customers (server settings
  `THEMEBOT_AI_DAILY_CAP_USD` / `THEMEBOT_AI_MONTHLY_CAP_USD`). Change them on the Usage page; empty
  = no limit.
- When a limit is reached, **new builds can't start** until the next UTC day or month. Customers see:
  "New builds are paused for today…". Builds already running finish within their own per-build
  budget.
- **Also set a monthly limit on the API key itself in the Anthropic console**, as a second lock.

## Calls made by hand (outside the app)

AI calls not made through the app (for example a test request from the server) are added to the usage
log by hand, tagged with what they were, so they show on the page as internal calls:

| When | What | Model | Tokens (in/out) | Cost |
|---|---|---|---|---|
| 2026-10-20 | API key test from the server ("Reply OK") | claude-haiku-5-5 | 18 / 4 | $0.0000038 |
| 2026-10-20 | Model list checks (Anthropic charges nothing for these) | — | — | $0 |

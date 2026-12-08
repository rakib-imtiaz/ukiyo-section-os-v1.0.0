# Competitor credit models: AI app builders and AI coding tools (research date 2026-12-05)

Scope: Emergent, Lovable, Bolt.new, Replit, Vercel v0, Cursor (now sold as Grok Build), plus Windsurf (now Devin Desktop), Base44, Claude usage credits and ChatGPT/Codex credits. All official pages below were read on 2026-12-05 unless a different date is given. "Search summary only" means the fact came from a search-result summary and the page itself was not opened; treat it as unconfirmed.

Manasites context: one 10-page site costs about $7.80 of AI, and a 7-page site costs about $2.11 (a 3.7x spread).

## 1. What is the unit, how many credits per dollar, and how is a credit tied to real AI cost?

### Takeaway
Two families exist. App builders (Lovable, Emergent, Base44) sell an abstract "credit" at about $0.20 to $0.60 each and charge a variable number of credits per action, based on the work done. Coding tools and model vendors (v0, Cursor/Grok Build, Windsurf/Devin, Claude, ChatGPT/Codex, Replit third-party APIs) meter raw tokens at published per-model or "API list" rates, in dollars. Bolt is in between: it sells raw LLM tokens as the unit. No product found charges a fixed price per action; all now meter by work, tokens or compute.

### Cited Findings

**Lovable (docs read 2026-12-05)**
- One credit is the single unit for building, chat, the built-in backend (Cloud), AI features in deployed apps and credit-billed connectors. Hosting is free. — [Lovable plans and credits](https://docs.lovable.dev/introduction/plans-and-credits)
- Plan mode costs 1 credit per message. Build mode is usage-based: examples run from 0.50 credits (change a button colour) to 2.00 credits (landing page with generated images). Goal-mode messages cost "noticeably more". Chat costs a fraction of a credit. — [Lovable plans and credits](https://docs.lovable.dev/introduction/plans-and-credits)
- Pricing page examples for Default mode: 0.50 to 1.70 credits. — [Lovable pricing](https://lovable.dev/pricing)
- Pro plan price per credit: 100 credits $25/mo ($0.25/credit) down to 10,000 credits $2,250/mo ($0.225). Business: 100 credits $50/mo ($0.50) down to 10,000 credits $4,300/mo ($0.43). Annual billing gives 2 months free (Pro 100 credits = $250/yr, about $0.21/credit). Per-credit figures are calculated from listed prices. — [Lovable subscription plans](https://docs.lovable.dev/introduction/subscription-plans)
- Plans are priced by credits, not seats; unlimited members share one credit pool. — [Lovable pricing](https://lovable.dev/pricing)

**Emergent (help center read 2026-12-05)**
- Credits "measure work the platform does". Code generation cost scales with change size and file complexity; testing, database operations, scheduled jobs and runtime LLM calls via the "Universal LLM Key" also use credits. A typical prompt costs "a handful of credits to hundreds". "Maxx mode" uses significantly more credits. — [Emergent: How credits work](https://help.emergent.sh/how-credits-work-basics)
- Publishing is a fixed monthly tier fee in credits (Starter, Launch, Grow, Scale, Elite), not usage-based. A published app needs at least 50 credits. Mobile apps add 10 credits/month. Republish, replace and rollback are free. — [Emergent: Managing credit usage](https://help.emergent.sh/managing-credit-usage); [Emergent help home](https://help.emergent.sh/)
- Plans: Free 10 credits; Standard $20/mo or $17/mo annual for 100 credits/month (about $0.17 to $0.20 per credit); Pro $200/mo or $167/mo annual for 750 credits/month (about $0.22 to $0.27 per credit). Per-credit figures are calculated. — [Emergent pricing](https://emergent.sh/pricing)
- Top-up packs run from 250 credits for $50 to 10,000+ credits for $2,000 (both $0.20/credit). — [Emergent: Managing credit usage](https://help.emergent.sh/managing-credit-usage)
- The help page does not publish per-action or per-model credit rates. — [Emergent: Managing credit usage](https://help.emergent.sh/managing-credit-usage)

**Bolt.new (support + pricing read 2026-12-05)**
- The unit is raw LLM tokens. Bolt uses tokens when it reads, thinks and builds. Most usage comes from reading and syncing project files, so bigger projects cost more per message. — [Bolt tokens](https://support.bolt.new/account-and-subscription/tokens)
- Free: 1M tokens/month with a 300K daily limit. Pro: $25/mo, "starts at" 10M tokens/month, no daily limit. Teams: $30/member/mo. Annual: "save up to 28%". — [Bolt pricing](https://bolt.new/pricing)

**Replit (docs + pricing read 2026-12-05)**
- Unit is dollars of credits. Core: $20/mo ($18 annual) with $20 of credits; Pro: $100/mo ($90 annual) with $100 of credits; higher Pro tiers at $215, $425, $825 and $2,000/mo are shown but not labelled. — [Replit pricing](https://replit.com/pricing); [Replit billing and refunds](https://docs.replit.com/help/billing-and-refunds)
- Agent uses "effort-based pricing": one checkpoint per request, priced by compute consumed. Simple requests (bug fixes) cost less; complex builds are bundled into one bigger checkpoint. Planning is billed in paid modes (Power, Max) even with no code change. Third-party APIs (Claude, ChatGPT, Gemini) are billed at the provider's public API rate. — [Replit AI billing](https://docs.replit.com/billing/ai-billing)
- History: until June 2025 each checkpoint cost a flat $0.25. Effort-based pricing launched June 18 (new users) and July 2, 2025 (all users). Simple requests can cost as little as $0.06; involved requests often more than $0.25, some several dollars. (Older than mid-2025 baseline: still the current model per docs.) — [Replit effort-based pricing recap](https://replit.com/blog/effort-based-pricing-recap)
- Hosting is metered separately: e.g. Autoscale compute units (1 RAM-second = 2 units, 1 CPU-second = 18 units), egress per byte, database hours. — [Replit usage-based billing](https://docs.replit.com/billing/about-usage-based-billing)

**Vercel v0 (docs updated 2026-12-04)**
- Credits are in US dollars. Plus $30/user/mo includes $30 credits; Business $100/user/mo includes $30 credits; Premium ($20 with $20 credits) is closed to new users. — [v0 docs: pricing](https://v0.app/docs/pricing)
- Usage is token-metered; tokens per credit depend on the model. Published per-1M-token rates: v0 Mini $0.10 in / $0.50 out; v0 Pro $2 / $10; v0 Max $4 / $20; v0 Max Fast $8 / $40 (plus cache read/write rates). — [v0 pricing](https://v0.app/pricing)
- Even with a linked ChatGPT subscription, each AI request carries a small platform fee in v0 credits. — [v0 docs: pricing](https://v0.app/docs/pricing)

**Cursor → Grok Build (read 2026-12-05)**
- cursor.com/pricing now returns a 308 redirect to grok.com/pricing, and Cursor help pages redirect to docs.grok.com "Grok Build" pages (observed directly on 2026-12-05). — [Grok Build: overages](https://docs.grok.com/build/agents-window/help/account-and-billing/overages)
- Search summaries report that SpaceX (merged with xAI) acquired Cursor in mid-2026 for about $60B (search summary only; articles not opened). — [Engadget (headline)](https://www.engadget.com/2237655/spacex-officially-acquired-ai-coding-startup-cursor/); [Semafor, 2026-06-17 (headline)](https://www.semafor.com/article/06/17/2026/spacex-wins-big-with-cursor)
- Cursor pricing policy (last updated 2026-05-21): Model API Fees = total tokens × the model provider's list rate; plus a "Cursor Token Fee" = total tokens × a Cursor token rate (Teams/Enterprise). — [Cursor pricing policy 2026-05-21](https://cursor.com/terms/pricing/2026-05-21)
- New "X Subscription" plans (Super, Ultra, Premium) give a weekly usage pool for first-party models (Grok, Composer). Third-party models (Claude, Gemini) on Premium and above draw from prepaid credit from the first request. Legacy plans (Pro, Pro+, Ultra, Teams) include a monthly usage budget; overage is billed at API rates with no markup. — [Grok Build: overages](https://docs.grok.com/build/agents-window/help/account-and-billing/overages)

**Windsurf → Devin Desktop (read 2026-12-05)**
- docs.windsurf.com now redirects to docs.devin.ai. In March 2026 Windsurf replaced prompt credits with daily and weekly quotas; extra usage is billed at API list prices for the model used, with fast/priority variants costing more. — [Devin Desktop quota](https://docs.devin.ai/desktop/accounts/quota)
- Old prompt credits were sold at $0.04 each (250 for $10); leftover add-on credits were converted to dollars of extra usage at the price paid. — [Devin Desktop quota](https://docs.devin.ai/desktop/accounts/quota)

**Base44 (read 2026-12-05)**
- Two credit types: message credits (AI builds/fixes) and integration credits (app calls to built-in email, image, AI, file services). No fixed cost per message; cost depends on scope, hidden work, model and effort level. Typical: simple change ~0.5, small feature ~1, complex module ~2, app-wide change ~3 to 4 credits. Costs are computed after the action runs. — [Base44 credits](https://docs.base44.com/Account-and-billing/Credits)

**Claude usage credits (read 2026-12-05)**
- On Pro, Max and Ultra, once a 5-hour or weekly limit is used up, requests switch to pay-as-you-go credits billed at standard API rates instead of being blocked. — [Claude: extra usage for paid plans](https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans)

**ChatGPT / Codex credits (read 2026-12-05)**
- Credits are a pay-as-you-go add-on after the included allowance (Plus/Pro; limited Free/Go). Codex and Work are charged in credits per million tokens; Word/Excel/PowerPoint at per-model token rates (e.g. GPT-5.6 Luna 5 in / 30 out credits per 1M tokens). Typical: Excel 5 to 20 credits per message, PowerPoint 10 to 50. — [OpenAI: credits for flexible usage](https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt)

### Inferences
- Retail price per abstract credit clusters at $0.20 to $0.30 for individual plans (Emergent $0.20, Lovable Pro $0.225 to $0.30), and $0.43 to $0.60 for team/business tiers (Lovable Business).
- At Lovable Pro rates ($0.25/credit), the Manasites AI cost of $7.80 equals about 31 credits and $2.11 about 8.4 credits, before any margin. At Emergent rates ($0.20/credit) it is 39 and 10.6 credits.
- Products that bill at "API list price" (Claude, Cursor legacy, Devin, Replit third-party calls) make their margin on the subscription, not on overage tokens. Products with abstract credits (Lovable, Emergent, Base44) hide the markup inside the credits-per-action number.
- A 3.7x cost spread between a 7-page and a 10-page site matches the industry move away from flat per-action pricing (Replit dropped the flat $0.25 checkpoint for this reason).

### Gaps
- Emergent and Lovable do not publish the formula from tokens to credits. No source shows their markup over model cost.
- Bolt Pro tiers above 10M tokens and their prices were not listed on the page read.
- Base44 plan prices and monthly credit amounts for paid plans were not on the pages read.
- New "X Subscription" (Grok Build) plan prices were not found on an official page. A search summary mentioned Plus $8 and Premium $30 (not confirmed).

## 2. Plans vs top-ups: allowance, rollover, packs, min/max, volume bonuses

### Takeaway
Most products sell a monthly plan allowance and let only paying subscribers buy top-ups. Plan credits usually roll over for a short time (about 2 months) or not at all. Top-up packs are flat-priced (no volume bonus found) and often cost the same or 20% more per credit than plan credits, which pushes users to upgrade. Base44 has stopped selling top-ups altogether.

### Cited Findings

**Summary table (short cells only)**

| Product | Plan credits roll over? | Top-up who | Top-up sizes | Top-up expiry |
|---|---|---|---|---|
| Lovable | Yes, 2 months | Pro/Business | 50 to 10,000 credits | 12 months |
| Emergent | No | Any (incl. Free) | 250 to 10,000+ | Never |
| Bolt | Yes, 2 months | Top Pro + annual | Not listed | Never |
| Replit | Pro: 2 months | Paid | Any amount | 6 months |
| v0 | Yes, 65 days | Paid | Not listed | 1 year |
| Grok Build | Weekly pool | Premium+ | Not listed | 365 days |
| Base44 | No | Discontinued | n/a | Existing ones run out |
| Claude | n/a (limits reset) | Pro/Max/Ultra | Any amount | 12 months (from 2026-12-07) |
| ChatGPT/Codex | n/a | Plus/Pro | Packs or custom | 12 months |

**Lovable**
- Top-up price: Pro $15 per 50 credits ($0.30); Business $30 per 50 ($0.60). Same on monthly and annual. — [Lovable credit top-ups](https://docs.lovable.dev/introduction/credit-top-ups)
- One-time pack sizes: 50, 100, 150, 200, 250, 300, 400, 500, 1,000, 2,000, 3,000, 5,000 or 10,000 credits. Each is a separate Stripe payment with its own receipt; buy as many as needed. — [Lovable credit top-ups](https://docs.lovable.dev/introduction/credit-top-ups)
- Only workspace admins/owners on Pro or Business can buy; Free must upgrade. — [Lovable credit top-ups](https://docs.lovable.dev/introduction/credit-top-ups)
- Plan credits roll over while subscribed and expire 2 months after issue (monthly) or 1 month after the annual period ends (annual). Daily/usage-specific grants (5 daily build credits, 20 Cloud, 4 AI, 1 connector per month) do not roll over. Usage order: usage-specific grants first, then general credits, soonest-expiring first. — [Lovable plans and credits](https://docs.lovable.dev/introduction/plans-and-credits)
- Referral: invitee gets 10 credits; referrer gets 100 credits on first paid month, then 25/paid month up to 400; rewards expire after 12 months. — [Lovable FAQ](https://docs.lovable.dev/introduction/faq)

**Emergent**
- Monthly plan credits refill to the plan cap each cycle and do not roll over. One-time top-ups never expire. Promotional/boost credits roll over until their shown expiry. Expiring credits are spent first. — [Emergent: Managing credit usage](https://help.emergent.sh/managing-credit-usage)
- Packs from 250 credits ($50) to 10,000+ ($2,000); custom volumes and annual prepaid bundles via support/sales. Credits appear within seconds in a single combined balance. — [Emergent: Managing credit usage](https://help.emergent.sh/managing-credit-usage); [Emergent plans](https://help.emergent.sh/plans-the-free-tier)
- Conflict: the help center says Free gets 10 credits "on your first day only", while the pricing page says "10 free monthly credits". — [Emergent plans](https://help.emergent.sh/plans-the-free-tier); [Emergent pricing](https://emergent.sh/pricing)

**Bolt.new**
- Upgrading is called "the most cost-effective option". Token reloads are only on the highest individual monthly Pro plan and on any annual Pro plan. Reloaded tokens do not expire. Reload price is shown at purchase and varies by plan; on annual plans, higher tiers cost less per 10M tokens. — [Bolt tokens](https://support.bolt.new/account-and-subscription/tokens)
- Paid plan tokens roll over and stay valid 2 months from the start of the cycle they were issued in; first-in, first-out. Free tokens do not roll over. Team tokens belong to each member, not a shared pool. — [Bolt tokens](https://support.bolt.new/account-and-subscription/tokens)

**Replit**
- One-time top-up: Settings > Billing > Add credits; choose an amount and review the total. Top-up credits expire 6 months after purchase; earliest-expiring used first. — [Replit managing spend](https://docs.replit.com/billing/managing-spend)
- Pro monthly credits roll over for 2 months. — [Replit AI billing](https://docs.replit.com/billing/ai-billing)
- Organisation budgets are set in $500 increments. — [Replit managing spend](https://docs.replit.com/billing/managing-spend)

**v0**
- Paid plan monthly credits roll over and expire after 65 days. $2 daily login credits (Premium/Plus/Business) expire at 00:00 UTC. Purchased credits expire 1 year after purchase and need an active paid plan to use. New users get a one-time $5. — [v0 docs: pricing](https://v0.app/docs/pricing)
- Plus/Business have a team "Shared Credit Pool" used only after a user's individual monthly credits run out. — [v0 docs: pricing](https://v0.app/docs/pricing)

**Grok Build (ex-Cursor)**
- Manual top-up under "Additional usage credits"; charged at purchase, not in arrears. Teams share one prepaid balance; only admins can buy. Purchased credit expires 365 days after purchase. — [Grok Build: overages](https://docs.grok.com/build/agents-window/help/account-and-billing/overages)
- Enterprise "Precommitted Usage" does not roll over and unused commitment is invoiced at term end (policy dated 2026-05-21). — [Cursor pricing policy](https://cursor.com/terms/pricing/2026-05-21)

**Base44**
- "You can no longer buy credit top-ups in Base44." Existing top-ups work until they run out or expire; upgrading is the stated way to get more. Gift cards are no longer sold (those bought before 2026-04-12 last 5 years). — [Base44 credit top-ups](https://docs.base44.com/Account-and-billing/credit-top-ups); [Base44 credits](https://docs.base44.com/Account-and-billing/Credits)
- Paid monthly credits expire at the next reset; a monthly-to-higher-monthly upgrade carries unused credits one cycle (capped at one month's worth). Free: 5/day, 25/month message credits. Other ways to earn: coupons, referrals, 20 credits for sharing a project on LinkedIn or X (once). — [Base44 credits](https://docs.base44.com/Account-and-billing/Credits)

**Windsurf / Devin Desktop**
- Pro, Teams and Max can buy extra usage after the daily/weekly quota is used; Free must wait for reset. Existing Pro subscribers keep $15/mo; Teams $30/seat. — [Devin Desktop quota](https://docs.devin.ai/desktop/accounts/quota)

**Claude / ChatGPT**
- Claude: "Buy usage credits", choose an amount; expiry date shown before confirming. No min/max published. — [Claude extra usage](https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans)
- ChatGPT/Codex: displayed packages, "Other amount" in local currency, or "Custom credits" by quantity, with a minimum shown at checkout. Unused credits expire after 12 months (Japan: 180 days for purchases after 2026-11-13). — [OpenAI credits](https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt)

### Inferences
- No product found offers bonus credits for bigger top-up packs. Volume discounts are given only on the subscription tier ladder (Lovable Pro $0.25 down to $0.225; Business $0.50 down to $0.43).
- Lovable prices top-ups 20% above its entry plan rate ($0.30 vs $0.25; $0.60 vs $0.50). Emergent prices top-ups at the same $0.20 as its Standard plan. Both designs push heavy users to a bigger plan.
- 12 months is becoming the standard top-up expiry (Lovable, v0, Grok Build, OpenAI, Claude from 2026-12-07). "Never expires" (Emergent, Bolt) is now the generous outlier. Replit's 6 months is the strictest.
- "Top-ups only for paying subscribers" is the norm (Lovable, Bolt, v0, Claude, Devin, Grok Build). Emergent is the exception: top-ups work on Free.
- A preset-pack list plus a "custom amount" field (OpenAI, Replit) covers both small and large buyers.

### Gaps
- Bolt reload prices: a search summary mentioned "$20 per 10M tokens, observed March 2026" from a third-party pricing index; not confirmed on Bolt's site.
- v0, Claude and Replit do not publish top-up minimum/maximum amounts on the pages read.
- Base44 gives no date or reason for stopping top-up sales.

## 3. Auto-recharge / auto top-up, thresholds and monthly caps

### Takeaway
Auto top-up is now standard among the larger players (Lovable, Replit, Claude, ChatGPT/Codex, Grok Build) and is always paired with a monthly spend cap. Lovable publishes the most detailed rules. It is usually off by default.

### Cited Findings
- **Lovable:** needs a saved card; top-up amount 50 to 10,000 credits (default 100, must exceed the threshold); threshold 25, 50 or 100 credits (default 25); monthly spend limit 100 to 100,000 credits or no limit (default 400), and a top-up that would pass the limit is cut down to fit. Limit resets on the 1st of each month at 00:00 UTC, not on the billing date. Warning at 80% of the limit; email when reached. — [Lovable credit top-ups](https://docs.lovable.dev/introduction/credit-top-ups)
- **Lovable failure handling:** on card decline/expiry, admins get an email and auto top-up does not retry for 7 days; on "try again later" bank responses it retries at the next threshold crossing; a "Retry now" button exists. Upgrading Pro→Business pauses auto top-up because the per-credit price changes. — [Lovable credit top-ups](https://docs.lovable.dev/introduction/credit-top-ups)
- **Replit:** auto-reload buys a new top-up when the balance runs low (thresholds not published). Usage limits block usage-based services until the next cycle or a raised limit. Setting the limit to $0.01 restricts usage to purchased credits only. — [Replit managing spend](https://docs.replit.com/billing/managing-spend)
- **Replit Enterprise hard budgets** pause paid Agent usage, new publishes and database changes, but published apps keep running and keep incurring charges. — [Replit managing spend](https://docs.replit.com/billing/managing-spend)
- **Grok Build:** auto top-up is off by default; when on, it charges the saved card for a chosen amount when the balance falls below a threshold. A monthly additional-usage limit pauses usage even if credit remains. Spend-limit enforcement "isn't instant", so usage can briefly pass the limit; on legacy plans that overage is held as a "temporary spend-limit credit", not billed, unless the user raises the limit in the same cycle. — [Grok Build: overages](https://docs.grok.com/build/agents-window/help/account-and-billing/overages)
- **Claude:** monthly spend limit ("Adjust limit" or "Set to unlimited"); auto-reload below a user-set threshold, web only; usage alerts as limits approach. — [Claude extra usage](https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans)
- **ChatGPT/Codex:** user sets a minimum balance and a target balance; when the balance drops below the minimum it buys only enough to reach the target (e.g. min 100, target 500, balance 40 → buys 460). Optional monthly cap applies only to auto reloads. Enabling it while already below the minimum can trigger an immediate purchase. — [OpenAI credits](https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt)
- **Emergent:** auto-recharge is documented only for the Universal LLM Key, which pulls from the main balance when the key drops below 5 credits. There is a low-balance email at 20% of the monthly allowance. — [Emergent: Managing credit usage](https://help.emergent.sh/managing-credit-usage); [Emergent: How credits work](https://help.emergent.sh/how-credits-work-basics)
- **Lovable / Base44 member limits:** admins can set per-member, per-project or per-group credit limits; Base44 shows an "Unusual spend" alert (last 7 days vs prior 7). — [Lovable plans and credits](https://docs.lovable.dev/introduction/plans-and-credits); [Base44 credits](https://docs.base44.com/Account-and-billing/Credits)

### Inferences
- A safe default pattern from the market: auto top-up off by default; threshold + fixed amount (or OpenAI's min/target); a monthly cap with a sensible default (Lovable: 400 credits ≈ $120 on Pro); 80% warning; email when capped; 7-day hold after a card failure.
- OpenAI's "refill to target" design avoids over-buying and suits variable job sizes such as Manasites' $2 to $8 builds.

### Gaps
- Replit, Claude and Grok Build do not publish allowed threshold or amount values.
- Bolt and v0 docs read do not mention auto top-up at all.

## 4. Expiry, refunds, downgrade and cancel

### Takeaway
Used credits are never refunded anywhere. Purchased credits are generally non-refundable too. Emergent is the most generous (prorated refund of unused subscription credits; top-ups never expire and work on Free). On cancel, most products freeze plan credits and give them back if the user returns before expiry.

### Cited Findings
- **Lovable:** subscription fees and credits are non-refundable except where law requires. On cancel, unused monthly and rollover credits are frozen (not refunded); top-up and bonus credits stay usable until expiry. Downgrade to Free freezes subscription credits; they return on re-upgrade before expiry. — [Lovable FAQ](https://docs.lovable.dev/introduction/faq); credits "not refundable or redeemable for cash" — [Lovable pricing](https://lovable.dev/pricing)
- **Emergent:** cancel takes effect at cycle end. Subscription credits expire at period end. Top-up credits never expire and can be used on Free; Emergent suggests downgrading to Free instead of cancelling to keep them. Prorated refunds are available for unused subscription credits after cancelling, minus published-app usage; top-ups are non-refundable. Reviews take 1 to 2 business days; refunds land in 5 to 10 business days. A chargeback before contacting support suspends the account. — [Emergent cancellation and refunds](https://help.emergent.sh/cancellation-refunds)
- **Bolt:** on cancel, all allocated tokens including rollover are lost at cycle end, but come back if the user resubscribes before they expire. Downgrade to a lower paid tier keeps higher-tier tokens until their 2-month expiry. — [Bolt tokens](https://support.bolt.new/account-and-subscription/tokens)
- **Replit:** AI usage charges are non-refundable because they "reflect compute that Replit already used". Subscription refunds are case by case. Billing receipts show refund status for top-ups. — [Replit billing and refunds](https://docs.replit.com/help/billing-and-refunds); [Replit managing spend](https://docs.replit.com/billing/managing-spend)
- **v0:** moving to Free drops unused monthly plan credits; purchased credits stay in the balance but need an active paid plan to use. — [v0 docs: pricing](https://v0.app/docs/pricing)
- **Base44:** on cancel, top-up credits are paused and come back if a paid plan is reactivated before they expire (search summary of the Base44 top-up page; the current page no longer states this). — [Base44 credit top-ups](https://docs.base44.com/Account-and-billing/credit-top-ups)
- **Claude:** purchases are generally non-refundable, even after cancelling; used credits never refunded. Direct-bought credits are refunded in some account moves (upgrade to Team, move to an organisation, "Start fresh"). After cancel the balance stays but needs an active paid plan. Credits bought from 2026-12-07 expire after 12 months; earlier ones never expire; Anthropic emails before expiry. — [Claude extra usage](https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans)
- **ChatGPT/Codex:** generally non-refundable; unused credits may be refunded for a verified billing error, unauthorised activity, a confirmed OpenAI service failure or a wrong account restriction. — [OpenAI credits](https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt)
- **Windsurf/Devin:** in the March 2026 switch, paid users got a free extra week, and annual subscribers who cancelled could request a refund for remaining months. — [Devin Desktop quota](https://docs.devin.ai/desktop/accounts/quota)

### Inferences
- "Freeze, don't delete" on cancel (Lovable, Bolt, Claude, v0) is the common, customer-friendly norm and limits refund requests.
- Emergent's "service failure" style refund exception (also in OpenAI's terms) is the closest any vendor gets to a policy for failed runs.
- Legal note seen in Claude and OpenAI pages: expiry rules can differ by country (Japan 180 days). A Manasites credit policy may need country carve-outs.

### Gaps
- Lovable, Bolt and v0 do not state any time-limited refund window for new subscribers.
- No vendor page read gives a formal "refund credits for a failed run" policy.

## 5. How usage is shown, per-action cost preview, and running out mid-task

### Takeaway
Every product shows a balance plus a usage history; most show the cost of each reply after it runs. True cost previews before a run are rare. Emergent's "maximum credits per prompt" with an approve-or-split prompt is the closest to a pre-run quote. When credits run out mid-task, products either let the balance go negative to finish (Emergent, OpenAI) or stop and charge only for work done (Lovable, Emergent).

### Cited Findings
- **Lovable:** each reply shows "Credits used" in its More options menu. Usage page filters by build/run credits, project, person, group and time. Usage can lag up to a minute (24 hours for Run credits). A low-credits alert in the project chat links to top-up options. A stopped Build request is charged for work done; a request stopped before any project change is not charged. At zero, building stops, AI features in deployed apps stop and Cloud-backed apps pause. — [Lovable plans and credits](https://docs.lovable.dev/introduction/plans-and-credits); [Lovable FAQ](https://docs.lovable.dev/introduction/faq)
- **Emergent:** balance in the top-right of the workspace; Account Settings → Credit Usage by category. Settings → Billing has a "maximum credits per prompt": if a plan exceeds it, Emergent asks the user to approve the overage or split the task. Low-balance notice under 5 credits. At zero, generation, builds and publishing pause; saved code stays; the user pays only for completed work; no overage billing; the build resumes with its context after a top-up. If a user has under 50 credits at renewal, the balance may go temporarily negative to finish an in-flight build; persistent negative balances can lead to the published app being taken down. — [Emergent: Managing credit usage](https://help.emergent.sh/managing-credit-usage)
- **Replit:** hover the usage icon in the Agent tab to see each checkpoint's cost; usage dashboard lags up to 30 minutes; alerts and budgets under Settings > Billing. — [Replit AI billing](https://docs.replit.com/billing/ai-billing). A search summary says Replit docs state it "asks for confirmation before paid actions start" (not confirmed on the page read).
- **Bolt:** Billing & usage shows the allocation incl. rollover and the exact next refill time. At the Free limit users can still edit code by hand in Code view at no token cost. — [Bolt tokens](https://support.bolt.new/account-and-subscription/tokens)
- **v0:** usage dashboard by project or chat; billing dashboard shows balances and expiry dates; model costs shown on hover in the model picker. When credits run out, generation pauses. — [v0 docs: pricing](https://v0.app/docs/pricing)
- **Base44:** per-message "Credits Used" in the reply menu; per-app usage view; usage-over-time chart and "Top consumers". When integration credits run out, the app's end users see a generic error that does not mention credits. — [Base44 credits](https://docs.base44.com/Account-and-billing/Credits)
- **Claude:** notice changes to "Now using credits" when a request runs on credits; usage page separates included usage from credit use. — [Claude extra usage](https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans)
- **ChatGPT/Codex:** if concurrent usage drains the balance mid-task, the balance can go negative; later purchases cover the negative first. A saved "ask me before using credits" instruction does not add an approval step. Codex app shows "Credits history" and "Top chats" by credits used, with model and reasoning effort. — [OpenAI credits](https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt)
- **Grok Build:** limit enforcement is not instant, so usage can briefly pass a cap. — [Grok Build: overages](https://docs.grok.com/build/agents-window/help/account-and-billing/overages)

### Inferences
- Since a Manasites build is one long job with a known page count, it can do something few competitors do: quote a credit range before the build starts (from page count), then reserve credits, then settle to actual cost.
- The two accepted answers for "ran out mid-job" are: (a) finish and allow a small negative balance (Emergent, OpenAI); (b) pause, keep the work, resume after top-up (Emergent, v0). Both avoid throwing away paid work.
- Showing a per-job cost after each run (Lovable, Base44, Replit) is table stakes.

### Gaps
- No vendor publishes how accurate its pre-run estimates are, or whether estimate overruns are capped.
- Bolt's behaviour when tokens run out mid-generation is not documented on the pages read.

## 6. Known user complaints and how products responded

### Takeaway
The main complaints everywhere are unpredictable burn, paying for the AI's own failed fixes, and no refunds. Responses so far: free fix allowances (Lovable, Base44), credits/refunds only for vendor billing bugs (Replit July 2025), and pausing instead of failing (Emergent). Nobody found refunds credits automatically for failed runs.

### Cited Findings
- **Replit (2025, possibly outdated but the model is unchanged):** after Agent 3 launched (2025-09-10), users reported $1,000 in one week vs $180 to $200/month before, $70 in one night, and $20 for one prompt. The Register (2025-09-18) reported no refunds or pricing change in response. — [The Register](https://www.theregister.com/2025/09/18/replit_agent3_pricing/)
- **Replit billing bug:** on 2025-07-11 (11:26 to 17:43 PDT) a cost-calculation error inflated checkpoint charges for about 6% of paying users; Replit auto-refunded or credited those charges and gave a $10 credit to all active users on the new pricing. Replit admitted effort-based pricing "can end up being more expensive over the lifetime of a project". — [Replit recap](https://replit.com/blog/effort-based-pricing-recap)
- **Lovable:** official FAQ gives 10 free fixes per account (shared between "Try to fix" and security fixes), each restored 24 hours after use; after that, fixes cost credits. — [Lovable FAQ](https://docs.lovable.dev/introduction/faq)
- **Lovable (anecdotal, search summary only):** G2/Trustpilot reviewers say the "Try to fix" loop can use 10 to 15 credits without a fix, and ask for refunds after the "2.0" issues; Lovable's position is that credits are consumed when prompts are processed even if the result is wrong. — [Lovable reviews, Trustpilot](https://uk.trustpilot.com/review/lovable.dev?page=9); [G2 response](https://www.g2.com/survey_responses/12854291)
- **Base44:** automatic fixes are free on paid plans (they cost credits on Free). — [Base44 credits](https://docs.base44.com/Account-and-billing/Credits)
- **v0:** a user reported $300 of credits spent on one project with persistent errors and "credits not refunded automatically after failures" (2026-04-14). Vercel staff only asked them to open a support case (2026-04-15). — [Vercel community thread](https://community.vercel.com/t/v0-persistent-errors-and-billing-issues-with-credits-not-refunding/38339/5)
- **Emergent (anecdotal, search summary only):** Trustpilot reviewers say refunds were refused because hosted jobs consumed credits in the background, and complain about repeated build failures and forced credit purchases. — [Emergent Trustpilot](https://trustpilot.com/review/emergent.sh)
- **Bolt (anecdotal, search summary only):** a Product Hunt reviewer said their balance dropped from 18.6M to 670K tokens with no support fix after 5+ hours; commentators say each debug retry re-reads the project and burns tokens. — [Bolt reviews, Trustpilot](https://uk.trustpilot.com/review/bolt.new)
- **Windsurf:** the 2026 switch from credits to quotas came with a free extra week and annual refund option (vendor response to the change). — [Devin Desktop quota](https://docs.devin.ai/desktop/accounts/quota)

### Inferences
- The strongest trust signals for Manasites would be: (1) no charge for a build that fails on Manasites' side; (2) a free retry or fix allowance; (3) a pre-build quote. All three address the complaints above, and only (2) is common in the market.
- Background usage that drains credits without user action (Emergent hosted jobs, Replit published apps) causes the angriest complaints. Manasites builds are user-started jobs, so it can promise "credits are only used when you start a build".

### Gaps
- No primary Reddit or Hacker News threads were opened; all complaint material except Replit (The Register, Replit blog) and v0 (Vercel forum) is search-summary level.
- No product found publishes a statistic on failed-run rates or refund volumes.

## 7. Payment provider

### Takeaway
Stripe is the visible default. Emergent routes payments by region across several providers. Mobile apps (Claude, Emergent via RevenueCat) use app-store in-app purchases.

### Cited Findings
- **Lovable:** Stripe; each top-up is a separate Stripe payment with its own receipt; invoices in the Stripe billing portal. — [Lovable credit top-ups](https://docs.lovable.dev/introduction/credit-top-ups); [Lovable subscription plans](https://docs.lovable.dev/introduction/subscription-plans)
- **Emergent:** payment routed by region via Stripe, Razorpay, PagBrasil, Paddle or RevenueCat; cancel via the Stripe customer portal. — [Emergent: Managing credit usage](https://help.emergent.sh/managing-credit-usage); [Emergent cancellation](https://help.emergent.sh/cancellation-refunds)
- **Replit:** docs refer to payment IDs starting with `pi_` (the Stripe PaymentIntent prefix; provider not named on the page). — [Replit billing and refunds](https://docs.replit.com/help/billing-and-refunds)
- **Claude:** credits can be bought in mobile apps where in-app purchases are offered; auto-reload is web only. — [Claude extra usage](https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans)
- **Base44:** top-up prices were shown in USD or ILS by location (search summary of the old top-up page). — [Base44 credit top-ups](https://docs.base44.com/Account-and-billing/credit-top-ups)

### Inferences
- Replit's `pi_` IDs strongly suggest Stripe.
- Emergent's multi-provider routing (Razorpay for India, PagBrasil for Brazil) shows that a global audience may need local payment rails beyond Stripe.

### Gaps
- Payment providers for Bolt, v0, Base44 and Grok Build were not visible on the pages read.
- If Manasites is sold through the Shopify App Store, Shopify's own app-billing rules may apply to credit sales. This was not researched here.

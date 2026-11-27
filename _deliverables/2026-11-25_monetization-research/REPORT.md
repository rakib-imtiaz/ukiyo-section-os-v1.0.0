# How Vibeport should make money

Research date: 2026-11-25. All prices in US dollars. Raw notes and all quotes: `notes.md` in this folder.

How to read the source marks:
- **[A]** I opened the page and read it myself.
- **[B]** A research helper opened the page. The numbers are "as read".
- **[S]** Search snippet only.
- **(not verified)** I could not confirm it.

I am not a lawyer. Section 3 is a careful reading of public text, not legal advice.

---

## 1. The answer

1. **Lovable and Bolt sell AI use.** Their product is an AI chat, so the credit is the product. Their profit is the margin on each credit. Anthropic also does not let another product use a customer's Claude plan login, so they could not offer it for Claude.
2. **Vibeport does not sell AI use. It sells a finished Shopify theme.** The customer pays for the recipe, the checks, the store setup and the fix loop. A person charges $481 to $2,000 or more for that job and takes 1 to 4 weeks.
3. **So when the customer brings the AI, they pay Anthropic for the AI and pay us for the result.** v0 already does this with ChatGPT plans: the user's plan pays for the AI, and v0 still takes "a small platform fee" on each request [A].
4. **Lead with a fixed price per site and a pass guarantee:** $149 / $299 / $499 with our AI. The customer sees the price before the build and does not pay for a failed build.
5. **Second: a monthly agency plan on the desktop app.** $199 a month for 3 computers. The agency's own Claude account pays for the AI. This is the "agency version" for Patrick.
6. **Drop:** "unlimited builds" as the pitch, credit packs with price ranges as the public web price, and Shopify App Store billing for now.
7. **The Claude rules:** to run the customer's own, unmodified Claude Code with their own sign-in is inside Anthropic's written rules today. I am about 80% sure. But in May 2026 Anthropic announced a change that moves exactly this kind of use to a small separate credit, and then paused it. Do not build the business on "free AI from the customer's plan".
8. **Do not sell the guarantee to strangers yet.** The last 3 real builds failed. Sell to a few agencies first, measure the pass rate, then open the per-site offer.

---

## 2. How others charge

### 2.1 AI site and app builders (they supply the AI)

| Product | Entry paid plan | Unit | Unused units | Failed runs |
|---|---|---|---|---|
| Lovable | $25/mo, 100 credits | Credit, by work done | Roll over, 2 months | No refund; 10 free fixes |
| Bolt.new | $25/mo, 10M tokens | Token | Roll over, 2 months | No refund |
| v0 | $30/user/mo | Dollar credits | Expire after 65 days | Not stated |
| Replit | $20/mo, $20 of credits | "Effort" | Core: no rollover | "non-refundable" |
| Base44 | $16/mo yearly, 100 credits | Message credit | Expire each month | No refund |
| Emergent | $20/mo, 100 credits | Credit, by task | Expire each month | Not found |
| Framer | Site plan + AI credits | AI credit | Not stated | Not found |
| Webflow | Workspace plan + credits | AI credit | Reset each month | Not found |
| Shopify Sidekick | Inside the Shopify plan | None | — | — |

Sources: Lovable docs [A][B], Bolt pricing and support [B], v0 docs [B], Replit docs [B], Base44 pricing and docs [B], Emergent pricing and help [B], Framer blog [B], Webflow help [S], Shopify AI page [B]. Firebase Studio is closing (no new workspaces since 2026-06-22) [B].

**What almost all of them do**
- They sell a monthly plan that holds a pool of credits. A bigger plan is a bigger pool.
- They do not publish a price per task. The cost follows the work the AI does.
- Unused credits expire in 0 to 2 months. Bought top-ups last longer (Lovable 12 months, v0 1 year, Bolt and Emergent "never expire").
- Teams pay by credits or by seat ($30 per member at Bolt, $30 to $100 per user at v0). Lovable has unlimited members.
- I found no agency or white-label plan. Lovable has a partner track with a 10% commission [S].

**Can the user bring their own AI?**
- Lovable, Bolt, Replit Agent, Base44, Emergent: no (not found in their docs) [B].
- **v0 is the exception.** "ChatGPT Plus, Pro, and Business users can build in v0 with their ChatGPT plan." And: "You still need a v0 credit balance when using your ChatGPT plan. Every request carries a small platform fee" [A]. Devin/Windsurf also lists "Use your ChatGPT plan" [A].
- This works because OpenAI runs an approved programme ("Sign in with ChatGPT", "launched with a limited set of partners") [A]. Anthropic has no such programme for Claude plans (see section 3).

**Failed runs and refunds**
- Lovable: "Subscription fees and credits are non-refundable, except where the law requires a refund." Each account has 10 free fixes; each one comes back 24 hours after use [A].
- Replit: "Replit AI usage charges are non-refundable" because "each charge reflects compute that Replit already used" [B].
- Base44: "Credits aren't refunded for tool behavior or AI mistakes." [B]
- Bolt: "Bolt subscriptions are non-refundable" [B].
- The only soft rules: a request that you stop before any change is free (Lovable, Base44).

**What users complain about**
- Credit burn on the tool's own mistakes is the top complaint. One survey of 200+ Lovable discussions found credit cost in 60% of negative reviews ("like a slot machine") [B].
- Replit users reported bills of $1,000 in a week after effort-based pricing started [B].
- When Cursor changed its pricing in June 2025, it apologized and wrote: "We will refund any unexpected charges" [B]. That is the only large refund I found.

**Money**
- Lovable: $400M yearly run rate in early 2026 (company, via TechCrunch) [B]. Sacra estimates $600M by September 2026 and a gross margin of 36% in May 2025 [A].
- Replit: Sacra estimates $525M in April 2026. "Gross margins have fluctuated between 36% and negative 14% in 2025" [A].
- Base44 (Wix): "nearing $250 million of ARR"; "58% non-GAAP gross margin in Q3, a significant improvement from near-zero in Q1" (Wix press release, 2026-11-10) [A]. This is the only margin a company published.
- Bolt: about 40% gross margin in May 2025 (Sacra estimate) [B].
- Lesson: a business that resells AI by the credit has thin margins until it is very large. Flat plans had thin or negative margins (Replit, Windsurf), and usage pricing replaced them (Replit, Cursor) [B].

### 2.2 Tools where the user brings the AI

| Tool | User brings | Free part | Paid part | Price |
|---|---|---|---|---|
| Zed | API key or Claude Code | Editor with own AI | Hosted AI, teams | $10; $30/seat |
| Cursor | API key (chat only) | Limited | Hosted models, agent | $8–200/mo |
| Cline | API key | All (open source) | Company controls | Custom |
| Kilo Code | API key | Extension | Teams; 5% fee on credits | $15/user |
| Warp | API key | Terminal | Agent use, teams | $20; $50/user |
| Raycast | API key | Launcher | Pro features | $10/mo |
| Conductor | Claude Code sign-in | Local use | Cloud workspaces | $50/mo (not verified) |
| cmux | Claude Code | App (open source) | Cloud computers, phone app | $50/mo |
| Nimbalyst | Claude Code sign-in | Solo use | Team work | $20/user |
| Vibe Kanban | Claude Code | Most users | Was $30/user | Closed April 2026 |
| opcode, Happy | Claude Code sign-in | All | None | Free |
| v0 | ChatGPT plan | — | Fee per request | In v0 credits |
| AI Engine (WordPress) | API key | Lite plugin | Pro plugin | $59/yr |
| Uncanny Automator | API key | Lite plugin | Automations | $20–60/mo |

Sources: Zed, cmux, Devin, v0, Vibe Kanban, Conductor docs [A]; the others [B] or [S]. Details in `notes.md` section 6.

**What users accept to pay for when they bring the AI**
- Most of these tools are free at the core.
- A solo paid tier costs about $8 to $20 a month. A team seat costs $15 to $35.
- Prices of $50 or more appear only when the vendor adds its own cost or its own result: cloud computers (cmux, Conductor, Warp) or company controls (Cline, Zed Business).
- A tool that only wraps the user's Claude sign-in has weak pricing power. Vibe Kanban closed and wrote: "the vast majority are free users and we couldn't find a business model that we could get excited about." [A]
- Vertical tools do better. WordPress plugins and automation tools sell a licence of $59 a year to $60 a month while the user pays the AI provider. They sell a finished job, not access to AI.
- Lesson for Vibeport: do not sell "a nicer way to run Claude Code". Sell the finished theme.

### 2.3 Other ways to get a Shopify theme

| Option | What the buyer gets | Price |
|---|---|---|
| Fudge | AI writes theme code as drafts | $79–700/mo |
| Replo | Page builder | $99–499/mo |
| Instant | Sections from Figma | $31–199/mo |
| PageFly | Page builder | $24–299/mo |
| Shogun | Page builder | $39–499/mo |
| Shopify Sidekick | AI blocks inside a theme | In the Shopify plan |
| Lovable + Shopify | Storefront stays on Lovable | Lovable + Shopify plans |
| Fiverr gig | "Lovable to Shopify" | $50–600 [S] |
| Freelancer.com | Figma to theme | $481 average bid |
| One fixed offer | 6 templates, 21 business days | $2,000 |
| Freelancer | Custom theme | $3,000–6,000 |
| Agency | Custom theme | $15,000–35,000 |

Sources: Fudge [A]; Instant, Replo, PageFly, Shogun, fixed offer [B]; Lovable + Shopify doc [A]; human prices from the 2026-11-19 research.

- **No direct competitor with a public price was found.** No tool turns a Lovable, Bolt or v0 export into a full, editable theme and shows a price.
- **Fudge is the closest price reference.** It uses credits: a new landing page takes about 30,000 to 100,000 credits, so $79 buys about 1 to 3 pages a month. Credits do not roll over [A].
- **Lovable's own Shopify integration is a real substitute for merchants.** The storefront stays on Lovable and Shopify runs the checkout: "real store URL will be your lovable.app or your custom domain" [A]. A Lovable user can now sell without a theme. They need us only if they want a native theme (theme editor, theme apps, no Lovable bill).
- **Shopify builds more AI into themes each quarter.** Sidekick block generation works on every Theme Store theme since 2025-12-10 [B]. Theme generation in "Canvas" exists for stores that have access [A]. Limits per plan: not verified.
- Both points push the same way: **agencies and freelancers are the safer first buyers.** They must deliver native themes, they build every month, and they can finish the last few percent by hand.

---

## 3. The Claude-plan rules

### 3.1 The question
May a product like Vibeport Desktop start the customer's own `claude` program, signed in with the customer's own Claude Pro, Max or Ultra plan?

**Short answer:** yes, under conditions, as the rules read on 2026-11-25. The rules changed four times in 2026 and Anthropic can change them again without notice.

### 3.2 The exact text (all read on 2026-11-25) [A]

**Claude Code "Legal and compliance" page**
https://code.claude.com/docs/en/legal-and-compliance

> Unless we've mutually agreed otherwise, preinstalling or running Claude Code in your products or services (e.g. in hosted sandboxes or other agent infrastructure) requires agreeing to our Commercial Terms of Service and complying with the conditions below:
> * **The Claude Code binary must not be modified.** Claude Code must be installed and run as published by Anthropic, and customers may not remove, disable, or restrict any authentication method built into it (including methods that permit signing in with a Claude account or the user's own API key).
> * **Customers may not pay for, resell, or intermediate Claude usage on their end users' behalf.** Each end user must authenticate with their own Anthropic API key, Claude subscription plan credentials, or 3P inference provider credential […]. That usage is billed directly to the end user under their own agreement with Anthropic […].

> Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users. Moreover, developers may not collect, store, or intermediate Claude.ai credentials or session tokens — sign-in to a Claude account must complete through Anthropic's own flow.

> Nor does it prevent an end user from signing in to the unmodified Claude Code binary with their own Claude subscription, including where a platform hosts Claude Code as described under *Can customers offer Claude Code in their products?* above.

> Advertised usage limits for Pro, Max, and Ultra plans assume ordinary, individual usage of Claude Code and the Agent SDK.

> Anthropic reserves the right to take measures to enforce these restrictions and may do so without prior notice.

**Claude Agent SDK overview**
https://code.claude.com/docs/en/agent-sdk/overview

> Unless previously approved, Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products, including agents built on the Claude Agent SDK. Use the API key authentication methods described in the Quickstart instead.

**Consumer Terms of Service** (effective Oct 8, 2025)
https://www.anthropic.com/legal/consumer-terms

> You may not share your Account login information, Anthropic API key, or Account credentials with anyone else. You also may not make your Account available to anyone else.

> Except when you are accessing our Services via an Anthropic API Key or where we otherwise explicitly permit it, to access the Services through automated or non-human means, whether through a bot, script, or otherwise.

**Usage Policy** (effective Nov 12, 2026)
https://www.anthropic.com/legal/aup

> Resell, proxy, or otherwise provide access to Claude through unauthorized means, including services that route requests through consumer subscriptions or misrepresent the product or client being used

**Support article "Use the Claude Agent SDK with your Claude plan"**
https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan

> **Update October 7, 2026:** Claude Max, Ultra, and Team plans now include monthly API credits. They cover the Claude API, Claude Managed Agents, and the Claude Agent SDK and `claude -p` when you run them with an API key from your linked Claude Console organization. Nothing changes for your plan: when you're signed in with your Claude plan, the Claude Agent SDK and `claude -p` still draw from your subscription limits.

> **Update June 15, 2026:** We've paused the previously-announced changes to Claude Agent SDK usage. For now, nothing has changed: Claude Agent SDK, `claude -p`, and third-party app usage still draw from your subscription limits.

### 3.3 What happened in 2026

| Date | Event |
|---|---|
| 2026-01-09 | Block on tools that copied Claude Code's identity (OpenCode) |
| 2026-02-19 | Docs: plan logins banned in "any other product"; OpenCode removed them |
| 2026-04-04 | Plans stopped covering OpenClaw-type tools; API or extra usage |
| By 2026-04-21 | The strict February sentence was removed |
| 2026-05-13 | Announced: `claude -p` and third-party apps move to a separate credit on June 15 |
| 2026-06-15 | Paused: "For now, nothing has changed" |
| 16–30 Aug 2026 | New section allows products that run unmodified Claude Code |
| 2026-10-07 | Max, Ultra, Team get monthly API credits; linked billing in beta |

Sources: VentureBeat 2026-01-09 and 2026-04-03 [A]; The Register 2026-02-20 and 2026-05-14 [A]; Wayback Machine snapshots of the legal page [A]; support articles [A]; Conductor blog 2026-06-15 [A].

- **Who was hit:** tools that put a Claude plan login into their own program (OpenCode, OpenClaw).
- **Who was not hit:** tools that start the real Claude Code program with the user's own sign-in. Conductor, Zed and Nimbalyst still work this way and say so on their sites. I found no action against such a tool (not verified beyond my searches).
- **The May plan is the real threat.** It named `claude -p` and third-party tools. Each plan would get a monthly credit equal to its price (Pro $20; Max $100 and $200 per secondary reports), with no rollover. Use above the credit would cost API rates [A]. Anthropic paused it and gave no new date.

### 3.4 Is Vibeport Desktop inside the rules?

The desktop app starts the customer's installed `claude` program in non-interactive mode (`claude -p … --output-format stream-json`). I saw this in `server/factory/runner.ts`.

| Anthropic's condition | Vibeport Desktop today | Status |
|---|---|---|
| Claude Code is not modified | Uses the customer's own install | OK |
| No sign-in method removed | Plan sign-in and API key both work | OK, keep both |
| We do not pay for or resell Claude use | Customer's account pays | OK |
| Sign-in through Anthropic's own flow | App starts `claude login` | Check the code |
| We never keep a Claude token | Not checked | Check the code |
| We agreed to the Commercial Terms | Console account exists (web version) | Confirm the company name |
| No Claude name or logo as our brand | Plain text only | OK |
| "Ordinary, individual usage" | Agencies may share one account | Risk |
| No "offer … rate limits" for our product | Page says "unlimited builds" on "your Claude plan" | Change the wording |

My reading:
- The legal page has a direct permission for our case: an end user who signs in to "the unmodified Claude Code binary with their own Claude subscription", where a product runs Claude Code. Anthropic added it in late August 2026. It is newer and more specific than the Agent SDK note.
- The Agent SDK note is the weak point. A strict reader can say that "unlimited builds on your Claude plan" is an offer of Claude rate limits for our product. The fix is in the wording and in equal support for API keys.
- An agency must not share one Claude account between people. Each person needs their own plan, or the agency uses a Claude Team plan or one API key for its own staff. The legal page allows that key case ("for use by the customer's own authorized users").

### 3.5 How sure am I?

| Statement | Confidence |
|---|---|
| The desktop model is allowed today, with the conditions above | About 80% |
| It will still be allowed, and still be paid by the plan, in 12 months | About 50% |
| An API key from the customer is safe | About 95% |

Why not higher than 80%: no Anthropic text names a paid product that starts `claude -p` for the user; the Agent SDK note says "unless previously approved"; "ordinary, individual usage" is not defined; I am not a lawyer. The 50% is a judgment from four rule changes in ten months, not a measured number.

### 3.6 The safe options

1. **API key as an equal option (do this now).** The customer pastes their own Anthropic API key into Claude Code. The app supports it already. Max and Ultra plans now include $100 and $200 of API credits a month that pay for `claude -p` with a key from the linked Console organization [A]. That covers about 1 large build or 2 to 3 medium builds a month.
2. **Plan sign-in stays, but not as the promise.** Say "your own Anthropic account pays for the AI". Do not say "unlimited" and do not promise that a plan covers builds.
3. **Linked billing for the web version (later).** Anthropic's new beta lets a customer link their Claude Console organization to our platform. "You run Claude for the customer, and we bill the customer directly." [A] It covers the `/v1/messages` API that our engine uses. It does not work with Pro, Max or Ultra plans. Anthropic reviews the app before it goes live.
4. **Ask Anthropic in writing.** The legal page says: "For questions about permitted authentication methods for your use case, please contact sales." A short e-mail with a yes in reply moves the 80% close to 100%. The owner must send it; I contacted nobody.

### 3.7 What it means for the business model

- Today the desktop model is legal and costs us no AI.
- If Anthropic restarts the May plan, a Pro user gets about $20 of build use a month and a Max user about $100. After that the build stops, or the customer pays API rates: $12 to $85 a build.
- An agency that bills a client $1,500 will accept $50 of AI. A merchant who expected "free on my $20 plan" will not.
- So the desktop plan must be worth its price even when the customer pays API rates for the AI. That is one more reason to sell the result, and to keep the web version (our AI, Commercial Terms, no plan rules) as the second leg.

---

## 4. The six options with our numbers

Inputs:
- Our AI cost for one build: small $12–25, medium $28–50, large $55–85 (owner's figures; one real large build cost $75.87).
- Stripe: 2.9% + 30¢ for a US card; subscriptions add 0.7% [A]. Managed Payments would take 3.5 points more on every line. An international card takes 1.5 points more.
- "Margin" = what we keep after AI cost and Stripe fees, before support time and the $50 a month of fixed costs.

| Option | Small | Medium | Large | Our margin | Work to build |
|---|---|---|---|---|---|
| A. Credits ×3 | $36–75 | $84–150 | $165–255 | 57–63% | Low |
| B. Own-Claude plan | $79/mo | $79/mo | $79/mo | 96% | Low |
| C. Fee + own AI | $79 + AI | $149 + AI | $249 + AI | 97% | High |
| D. Per site | $149 | $299 | $499 | 78–80% | Medium |
| E. Shopify billing | $149 | $299 | $499 | Like D | Blocked |
| F. Agency plan | ~$50/site | ~$50/site | ~$50/site | 96% | Low–medium |

### A. Credits only (the Lovable way)
- **Customer pays:** our AI cost × 3. The price is a range, and the customer also pays for a failed build.
- **Our margin:** 63% on the $99 pack, 60% on $299, 57% on $899.
- **The weak point:** refunds. If we refund 1 failed build in 3, the margin falls to about 47%. At 1 in 2 it falls to about 30%.
- **Suits:** nobody well. Our customers build a few sites, not hundreds of prompts. A range of "$40–75" is the thing users hate most at Lovable and Replit.
- **Risks:** cost spikes are covered (price follows cost). Trust is not: failed builds eat credits.
- **Work:** exists. Needs Stripe only.

### B. Bring-your-own-Claude subscription (today's desktop plan)
- **Customer pays:** $79 a month (Solo) or $199 (Studio), plus $20 to $200 a month to Anthropic.
- **Our cost:** no AI. We keep $75.86 of $79 and $191.54 of $199.
- **Suits:** agencies and freelancers who build every month and can install Claude Code.
- **Risks:**
  - Anthropic's paused change (section 3.7).
  - A merchant builds one site and cancels. Income from that customer: $79.
  - An agency can pay one month, build ten client sites, and cancel.
  - "Why do I pay twice?" Solo tools of this kind sell for $8 to $20 a month.
  - Only a Windows installer exists today.
- **Work:** mostly done (plans, computers, sign-in). Needs Stripe subscriptions, the trial and code signing.

### C. Hybrid
- **C1, platform fee plus credits:** two meters for a customer who builds twice a year. Too complex. Do not build it.
- **C2, per-site fee, customer's own API billing:** the customer links their Claude Console organization (linked billing). Anthropic bills them $12–85 for the AI. We charge $79 / $149 / $249 for the site.
  - Customer total: about $91–104, $177–199, $304–334.
  - Our margin: about 97%. No AI cost, no cost spikes, no cost for failed builds.
  - Risks: beta product; Anthropic must approve the app; the customer needs a Console account with credit.
  - Work: high. Good as a later add-on, not for launch.

### D. Per site, one-time price, pay for the result
- **Customer pays:** $149 / $299 / $499, fixed, shown before the build. If the build fails our check: a free re-run or no charge.
- **Our cost and margin:**
  - Expected case (middle of the cost range, 1 free re-run in every 3 builds): cost $25 / $52 / $93. We keep $120 (80%), $238 (80%), $391 (78%).
  - Bad case (top of the cost range, every build runs twice): cost $50 / $100 / $170. We keep $94 (63%), $190 (64%), $314 (63%).
- **Suits:** everybody who builds now and then. Merchants, freelancers, and an agency's first try.
- **Risks:**
  - Builds are not reliable yet. A guarantee on an unreliable product burns AI money and trust.
  - A customer can keep a "failed" draft theme that is 88% right. Remove the draft when we do not charge.
  - Very big sites. Stop the fixed price at 20 page types and quote above that.
- **Work:** medium. The "quote before you build" step is already planned. Add size tiers, a card hold, and the re-run rule.

### E. Shopify App Store app with Shopify billing
- **Fees are fine:** "You keep 100% of your first $1,000,000 USD in lifetime gross app revenue, and 85% of earnings above that", plus a 2.9% processing fee [A]. One-time charges and usage charges with a cap exist in the Billing API [A][B].
- **The blocker is review, not money.**
  - An App Store app must use Shopify billing [A].
  - A public app that writes theme files needs an exemption, and "we might revoke an exemption" [A].
  - One developer's app that uploads a theme got the exemption, then failed review for "distributing a new theme without going through the Shopify Theme Store" (community thread, 2025-09-29) [A]. This is one report, not official policy (not verified as policy).
- **Verdict:** drop for launch. Look again after 50 paid builds.

### F. Agency plan (for Patrick to sell)
- **Customer pays:** $199 a month for 3 computers and up to 20 new sites a month, or $499 for 10 computers. The agency's own Claude account pays for the AI.
- **Our cost:** no AI. We keep about 96%.
- **The agency's resale margin:**
  - Client price for a medium site: $1,500 (low end of the freelance market).
  - Studio plan at 4 sites a month: $50 a site, plus $28–50 of AI at API rates (or inside their Claude plan). The agency keeps about 93–95%.
  - Web balance instead (our AI): $230–249 a medium site. The agency keeps about 84%.
- **Reference prices agencies pay now:** Fudge $79–700, Replo $99–499, GoHighLevel $97 / $297 / $497 with resale rights at the top, Duda white label $199 [A].
- **Risks:** the same Anthropic risk as B, but agencies can absorb API-rate AI. Support load when a client site fails.
- **Work:** low to medium. A counter for new sites per month, more computers per account, the agency's logo on the match report.

---

## 5. Recommendation and launch prices

### 5.1 The model
- **Lead: D, a fixed price per site with a pass guarantee.** This is the first price on the page. It answers "what do I pay for": the finished theme.
- **Second: F, the agency plan on the desktop app** (built on B). It is the offer for people who build every month. It goes on sale first, because the desktop app is closer to ready and a failed build costs us no AI.
- **Drop:**
  - A as the public web price. Keep credits only as the hidden meter and as an agency's prepaid balance.
  - "Unlimited builds" and any promise that a Claude plan covers builds.
  - C1 (fee plus credits) and E (App Store) for now.
- **Later:** C2 (customer's own API billing through linked billing) as a cheaper web option.

### 5.2 Launch price table

**Vibeport on the web: AI included, pay per site**

| Size | Kinds of page | Price |
|---|---|---|
| Small | Up to 5 | $149 |
| Medium | 6 to 12 | $299 |
| Large | 13 to 20 | $499 |
| Bigger | 21+ or a big catalog | Quote |

- The plan and the price are free. The customer sees both before the build.
- The card is held at the start and charged when the build passes our check (92% match). If it does not pass: one free re-run, or no charge.
- Fix rounds are free for 14 days.

**Prepaid balance for agencies (web)**

| You pay | You get | Medium site costs |
|---|---|---|
| $1,000 | $1,200 | $249 |
| $2,500 | $3,250 | $230 |

**Vibeport Desktop: your own Anthropic account pays for the AI**

| Plan | Month | Year | Computers | New sites a month |
|---|---|---|---|---|
| Trial | $0 for 7 days | — | 1 | 1 |
| Solo | $79 | $756 | 1 | 5 |
| Studio | $199 | $1,908 | 3 | 20 |
| Agency | $499 | $4,790 | 10 | 60 |

- Re-builds and fix rounds on the same site do not count.
- Studio and Agency: the agency's logo on the match report.
- Founding offer for the first 10 agencies: 50% off for 3 months, for feedback and one case study.

**What we keep (after AI and Stripe)**

| Product | Expected | Bad case |
|---|---|---|
| Small site, $149 | $120 (80%) | $94 (63%) |
| Medium site, $299 | $238 (80%) | $190 (64%) |
| Large site, $499 | $391 (78%) | $314 (63%) |
| Balance $1,000 | $755 (75%) | $563 (56%) |
| Solo $79 | $76 (96%) | Same |
| Studio $199 | $192 (96%) | Same |
| Agency $499 | $481 (96%) | Same |

### 5.3 Why these numbers
- **$149 / $299 / $499 is 6 to 8 times our expected AI cost.** At ×3 one refund in three builds cuts the margin to 47%. At these prices we keep more than 60% even if every build runs twice.
- **It is still far below a person.** $149 is 69% below the $481 average bid. $299 is 85% below the $2,000 fixed offer. $499 is 83% below the cheapest freelance custom theme ($3,000).
- **It fits what Shopify tools cost.** Fudge charges $79 a month for 1 to 3 landing pages. We deliver a whole site once.
- **$199 for 3 computers is $66 a seat.** That is above developer tools ($15–35 a seat) because we deliver a result. It is inside the band agencies pay for Shopify tools ($79–700).
- **A cap on new sites a month** stops "pay one month, build ten clients, cancel". It costs honest users nothing.
- **No public data shows what agencies will pay for this job.** These prices are a proposal to test (see section 7).

### 5.4 The "why" for Patrick, in plain words
> Lovable sells AI. We sell a finished Shopify theme.
> At Lovable every message costs them AI money, so they sell credits.
> For us the AI is only the fuel.
> If you want us to supply the fuel, you pay per site: $149 to $499, fixed, and nothing if the build fails our check.
> If you bring your own fuel, you pay a flat $199 a month for the machine and you pay Anthropic for the AI.
> Either way you get a theme that a freelancer sells for $500 to $2,000, in hours and not in weeks.

### 5.5 What to change in the product
1. **Pass first, sell second.** No paid per-site sale to strangers until the test sites pass (see section 7).
2. **Quote before the build.** The planning step counts the kinds of page and picks the size. Already on the TODO list.
3. **Card hold, charge on pass.** Stripe Checkout can hold a card and capture later; a hold lasts about 7 days (5 for some Visa cases) [A]. Cancel the hold when a build fails. Stripe's fee on a cancelled hold: not verified.
4. **A hidden AI budget for each size.** About $50 / $100 / $170. When a build reaches it, stop and mark it "needs a look".
5. **When we do not charge, remove the draft theme.**
6. **Count new sites per month on desktop plans.** The Cloud already serves the recipe per project.
7. **Show API key and plan sign-in as equal choices.** Anthropic requires that no sign-in method is removed. Tell Max and Ultra users that their plan includes $100 or $200 of API credits a month.
8. **Check the sign-in code.** `claude login` must run Anthropic's own flow only. The app must never read or keep a Claude token.
9. **Check one price in the engine.** `engine/src/models.ts` uses $0.20 per million tokens for Sonnet 5.5 cache reads. Anthropic's price page shows $0.10 today [A]. Cache reads are about half of a build. If the page is right, a large build on the web costs about $40, not $60. Compare with one real invoice.
10. **Later:** linked billing for the web version; a Mac installer.

### 5.6 What to change on the landing page
1. Pricing headline: from "Pay for the software, or for the AI it uses" to "Pay for the finished theme".
2. Show the per-site table first. Move packs to "for agencies" as a prepaid balance.
3. Replace "Stopped early? … you pay only for the work it did" with the guarantee: "If the build does not pass our check, we run it again free or you do not pay."
4. Remove "Unlimited builds". Write "No build fees. Up to 5 new sites a month."
5. Change the Claude lines. Suggested text: "Vibeport Desktop runs Claude Code on your computer. You sign in to Claude Code with your own Anthropic account: a Claude plan or an API key. Anthropic bills you for the AI." Add: "Anthropic can change what its plans include."
6. Studio: add "Each person uses their own Anthropic account."
7. The page says "For Windows, Mac and Linux". Only a Windows installer exists. Say "Windows now, Mac later".
8. Add Ultra to the list of plans, and say "large sites need Max, Ultra or an API key".

### 5.7 Sell order
1. Now: one real build passes end to end (already on the TODO list).
2. Then: Patrick and 3 to 5 agencies he knows, on Studio at the founding price. A failed build costs us no AI there.
3. When the pass rate target is met and the build sandboxes are in: open the per-site offer on the web.

---

## 6. Decision cards for Patrick

Tick one box on each card. The suggested choice is marked.

**Card 1. What do we sell?**
- [ ] A. A fixed price per site, plus a monthly plan for agencies. *(suggested)*
- [ ] B. A monthly plan only.
- [ ] C. Credit packs only, like Lovable.

**Card 2. Price per site when we supply the AI**
- [ ] A. $149 / $299 / $499. *(suggested)*
- [ ] B. $99 / $249 / $449, lower to win first customers.
- [ ] C. Keep credit packs at cost × 3 (about $40–255 a site, the customer pays for failed builds).

**Card 3. The promise when a build fails our check**
- [ ] A. One free re-run. If it still fails, we finish it by hand in 3 working days for the first 20 sites; after that, no charge. *(suggested)*
- [ ] B. One free re-run, then no charge.
- [ ] C. No promise. The customer pays for the work done.

**Card 4. The agency version**
- [ ] A. Studio $199 a month (3 computers, 20 new sites) and Agency $499 a month (10 computers, 60 new sites). *(suggested)*
- [ ] B. One plan: $299 a month, 5 computers, no limit on sites.
- [ ] C. A one-time licence of $3,995 plus $1,195 a year (the October idea).

**Card 5. First agencies**
- [ ] A. The first 10 agencies get 50% off for 3 months, for feedback and one case study. *(suggested)*
- [ ] B. Full price from the first day.
- [ ] C. Free for 3 agencies for one month.

**Card 6. Limits on the monthly plans**
- [ ] A. A cap on new sites a month (5 / 20 / 60). Re-builds are free. *(suggested)*
- [ ] B. No cap.
- [ ] C. A small fee for each site above the cap ($29).

**Card 7. Solo price**
- [ ] A. Keep $79 a month and watch how many trials pay. *(suggested)*
- [ ] B. Start at $49 a month.
- [ ] C. No Solo plan; one person buys per site on the web.

**Card 8. Who pays for the AI on the desktop app**
- [ ] A. The customer's Claude plan or the customer's API key, both shown as equal. *(suggested)*
- [ ] B. API key only. Safest with Anthropic, but the customer pays $12–85 a build.
- [ ] C. Claude plan only.

**Card 9. Written answer from Anthropic**
- [ ] A. Send Anthropic's sales team a short question now and keep the reply. *(suggested)*
- [ ] B. Rely on the public text.

**Card 10. How do partners who sell for us earn?**
- [ ] A. They sell finished sites to their own clients at their own price. No programme needed. *(suggested)*
- [ ] B. A commission of 20% for 12 months on each agency they bring.
- [ ] C. Wholesale: 30% off for 10 or more computers.

**Card 11. Shopify App Store**
- [ ] A. Not now. Look again after 50 paid builds. *(suggested)*
- [ ] B. Apply for the theme permission now.

---

## 7. Risks and what to measure

### 7.1 Risks

| Risk | How likely | What we do |
|---|---|---|
| Builds keep failing | High today | Agencies first; guarantee later; hand finish |
| Anthropic moves `claude -p` to a small credit | Real, no date | API key equal; no "unlimited"; web as second leg |
| Anthropic limits third-party use more | Low to medium | Written answer; API key mode |
| AI cost above the guide | Medium | Hidden budget per size; quote above 20 page types |
| One site, then cancel | High for merchants | Per-site price for them; site caps on plans |
| Customer keeps a failed draft | Medium | Remove the draft when we do not charge |
| Lovable or Shopify removes the need | Medium, 12 months | Focus on agencies and native themes |
| Refund fights and chargebacks | Low to medium | Charge on pass only; clear check score |
| Agency shares one Claude account | Medium | Say it on the page; one account per person |
| Shopify changes custom-app rules | Low to medium | Watch; keep the guided connect |

More detail on the first two:
- **Reliability decides everything.** With a 50% pass rate, the per-site offer still keeps more than 60%, but half of the customers have a bad first hour. On the desktop plan a failed build burns the customer's own Claude limits. Agencies forgive this; merchants do not.
- **The Anthropic change would not kill the desktop plan.** It would turn "AI inside your plan" into "AI at cost, about $12–85 a build". The plan price must make sense in that world too. $199 a month for an agency does. $79 for a merchant with one site may not, and that merchant belongs on the per-site offer.

### 7.2 What to measure in the first 60 days

| Measure | Target | If we miss it |
|---|---|---|
| Builds that pass with no help | 70% or more | Keep the guarantee closed |
| Builds that pass after one re-run | 90% or more | Fix the recipe before marketing |
| AI cost per build, by size (worst 1 in 10) | Under 25% of the price | Raise the price or lower the size limits |
| Quote → paid (web) | 10% or more | Test $99 / $249 / $449 |
| Trial → paid (desktop) | 15–20% | Test Solo at $49 |
| No-charge rate (web) | Under 15% | Stop ads; fix first |
| New sites per agency per month | Know the number | Set the caps from data |
| Desktop plans still paid in month 2 | Agencies 80%+ | Push merchants to per-site |
| Builds stopped by Claude plan limits | Under 10% | Recommend Max, Ultra or API key |
| Share of desktop users on an API key | Know the number | Shows the damage of an Anthropic change |
| Support minutes per build | Under 30 | Fix the top 3 causes |

Also do each week: read Anthropic's support article 15036540 and the legal page. They are the early warning.

The targets in this table are my proposals. No public benchmark exists for them, except the trial rate (about 18% for no-card trials in the earlier research).

---

## 8. Sources

All checked on 2026-11-25. Marks: [A] opened by me, [B] opened by a research helper, [S] search snippet only.

### Anthropic
- [A] Claude Code legal and compliance — https://code.claude.com/docs/en/legal-and-compliance
- [A] Earlier versions of that page (2026-02-21, 04-21, 06-16, 08-04, 08-16, 08-30) — https://web.archive.org/web/2026*/https://code.claude.com/docs/en/legal-and-compliance
- [A] Claude Agent SDK overview — https://code.claude.com/docs/en/agent-sdk/overview
- [A] Claude Code authentication — https://code.claude.com/docs/en/authentication
- [A] Run Claude Code programmatically — https://code.claude.com/docs/en/headless
- [A] Consumer Terms of Service (effective 2025-10-08) — https://www.anthropic.com/legal/consumer-terms
- [A] Commercial Terms of Service (effective 2025-06-17) — https://www.anthropic.com/legal/commercial-terms
- [A] Usage Policy (effective 2026-11-12) — https://www.anthropic.com/legal/aup
- [A] Use the Claude Agent SDK with your Claude plan — https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan
- [A] Monthly API credits for Max, Ultra, and Team plans — https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans
- [A] Offer linked billing in your platform — https://support.claude.com/en/articles/18467110-offer-linked-billing-in-your-platform
- [A] Linked billing developer docs — https://platform.claude.com/docs/en/manage-claude/oauth-apps/organization-billing-connections
- [A] Use Claude Code with your Pro, Max, or Ultra plan — https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan
- [A] Claude plan prices — https://claude.com/pricing
- [A] Claude API prices — https://platform.claude.com/docs/en/about-claude/pricing

### News on Anthropic's rule changes
- [A] VentureBeat, 2026-01-09 — https://venturebeat.com/technology/anthropic-cracks-down-on-unauthorized-claude-usage-by-third-party-harnesses
- [A] The Register, 2026-02-20 — https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access
- [A] VentureBeat, 2026-04-03 — https://venturebeat.com/technology/anthropic-cuts-off-the-ability-to-use-claude-subscriptions-with-openclaw-and
- [A] The Register, 2026-05-14 — https://www.theregister.com/ai-ml/2026/05/14/anthropic-tosses-agents-into-the-api-billing-pool/5240748
- [A, paywalled after the intro] The Decoder, 2026-06-16 — https://the-decoder.com/anthropic-backs-off-unpopular-billing-overhaul-as-price-war-with-openai-looms/
- [S, page returned HTTP 403] The New Stack — https://thenewstack.io/anthropic-pauses-claude-agent-sdk-subscription-change/
- [A] Conductor blog, 2026-06-15 — https://conductor.build/blog/claude-subscription-update
- [A] Conductor docs, Claude Code — https://www.conductor.build/docs/reference/harnesses/claude-code

### AI builders
- [A] Lovable FAQ — https://docs.lovable.dev/introduction/faq
- [A] Lovable plans and credits — https://docs.lovable.dev/introduction/plans-and-credits
- [B] Lovable subscription plans — https://docs.lovable.dev/introduction/subscription-plans
- [B] Lovable top-ups — https://docs.lovable.dev/introduction/credit-top-ups
- [A] Lovable Shopify integration — https://docs.lovable.dev/integrations/shopify
- [A] Sacra on Lovable (estimates) — https://www.sacra.com/c/lovable
- [B] TechCrunch on Lovable, 2026-03-11 — https://techcrunch.com/2026/03/11/lovable-says-it-added-100m-in-revenue-last-month-alone-with-just-146-employees/
- [B] Survey of Lovable complaints — https://designrevision.com/blog/why-developers-switch-from-lovable-survey-results
- [B] Bolt pricing — https://bolt.new/pricing
- [B] Bolt tokens — https://support.bolt.new/account/tokens
- [B] Bolt billing — https://support.bolt.new/account-and-subscription/billing
- [B] Sacra on Bolt (estimates) — https://sacra.com/research/bolt-new
- [B] v0 pricing docs — https://v0.app/docs/pricing
- [A] v0 with a ChatGPT plan (updated 2026-11-24) — https://v0.app/docs/chatgpt
- [A] OpenAI, using your ChatGPT plan in other apps — https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites
- [B] Replit pricing — https://replit.com/pricing
- [B] Replit billing and refunds — https://docs.replit.com/help/billing-and-refunds
- [B] Replit plans — https://docs.replit.com/help/pricing-and-plans
- [A] Sacra on Replit (estimates) — https://sacra.com/research/replit
- [B] The Register on Replit pricing, 2025-09-18 — https://www.theregister.com/2025/09/18/replit_agent3_pricing/
- [B] Base44 pricing — https://base44.com/pricing
- [B] Base44 credits — https://docs.base44.com/Account-and-billing/Credits
- [A] Wix Q3 2026 results, 2026-11-10 — https://www.wix.com/press-room/home/post/wix-reports-third-quarter-2026-results
- [B] Emergent pricing — https://emergent.sh/pricing
- [B] Emergent plans and credits — https://help.emergent.sh/plans-and-credits
- [B] Firebase Studio shutdown — https://firebase.google.com/docs/studio/migrating-project
- [B] Framer AI credits — https://www.framer.com/blog/ai-credits-simpler-plans-and-lower-prices/
- [S] Webflow AI credits — https://help.webflow.com/hc/en-us/articles/51060121155347
- [B] Shopify AI page — https://www.shopify.com/ai
- [B] TechCrunch on margins, 2025-08-07 — https://techcrunch.com/2025/08/07/the-high-costs-and-thin-margins-threatening-ai-coding-startups/
- [B] Cursor, "Clarifying our pricing" — https://cursor.com/blog/june-2025-pricing
- [A] Intercom Fin pricing ("$0.99 per outcome", "Never pay if Fin can't answer") — https://fin.ai/pricing

### Bring-your-own-AI tools
- [A] Zed — https://zed.dev/pricing
- [A] Devin / Windsurf — https://devin.ai/pricing
- [A] cmux — https://cmux.com/pricing
- [A] Vibe Kanban shutdown, 2026-04-10 — https://vibekanban.com/blog/shutdown
- [B] Cursor — https://cursor.com/pricing and https://cursor.com/help/models-and-usage/api-keys
- [B] Cline — https://cline.bot/pricing and https://cline.bot/blog/the-economic-realities-of-commodity-subscription-models
- [B] Kilo Code — https://kilo.ai/pricing
- [B, competitor's page] Roo Code shutdown — https://kilo.ai/compare/roo-code-shutdown-roomote
- [B] Warp — https://www.warp.dev/pricing
- [B] Raycast — https://www.raycast.com/pricing
- [B] Nimbalyst — https://nimbalyst.com/pricing
- [S] Conductor pricing — https://conductor.build/pricing
- [B] Conductor Series A — https://www.conductor.build/blog/series-a
- [B] opcode — https://github.com/winfunc/opcode
- [B] Happy — https://happy.engineering
- [B] Msty — https://msty.ai/pricing/
- [B] BoltAI — https://boltai.com/pricing
- [B] AI Engine (WordPress) — https://meowapps.com/ai-engine/
- [B] Uncanny Automator — https://automatorplugin.com/pricing/
- [B] n8n — https://n8n.io/pricing/

### Shopify and competitors
- [A] Shopify app revenue share — https://shopify.dev/docs/apps/launch/distribution/revenue-share
- [A] Shopify app billing — https://shopify.dev/docs/apps/launch/billing
- [B] One-time purchases — https://shopify.dev/docs/apps/launch/billing/manual-pricing/support-one-time-purchases
- [B] Usage-based charges — https://shopify.dev/docs/apps/launch/billing/subscription-billing/create-usage-based-subscriptions
- [A] Access scopes and the theme exemption — https://shopify.dev/docs/api/usage/access-scopes
- [A] Community thread on a theme-uploading app, 2025-09-29 — https://community.shopify.dev/t/clarification-on-theme-api-exemption-for-creating-vs-editing-themes-in-app-review-process/23219
- [A] Partner earnings — https://help.shopify.com/partners/help-support/faq/earnings
- [B] Theme Store requirements — https://shopify.dev/docs/storefronts/themes/store/requirements
- [A] Theme generation and Canvas — https://help.shopify.com/en/manual/online-store/themes/theme-generation
- [B] Sidekick block generation, 2025-12-10 — https://changelog.shopify.com/posts/ai-block-generation-for-all-theme-store-themes
- [A] Fudge — https://www.fudge.ai/pricing
- [B] Instant — https://instant.so/pricing
- [B] Replo — https://replo.app/pricing
- [B] PageFly — https://apps.shopify.com/pagefly
- [B] GemPages — https://apps.shopify.com/gempages
- [B] Shogun — https://apps.shopify.com/shogun
- [B] SuperDesign — https://superdesign.dev/docs/features/canvas/create-shopify-theme
- [B] Fixed-price Figma to Shopify offer — https://karangoyal.cc/hire/figma-to-shopify-theme
- [S] Fiverr, Lovable to Shopify — https://fiverr.com/ecom_designss/convert-your-lovable-ai-website-to-shopify
- [B] LitExtension — https://litextension.com/pricing.html
- Earlier internal research (2026-11-19) — `research_notes/Desktop app licensing and distribution/freelance_rates.md`

### Agency price references and payments
- [A] Duda — https://www.duda.co/pricing
- [A] GoHighLevel — https://www.gohighlevel.com/pricing
- [A] Relume — https://www.relume.ai/pricing
- [A] Stripe prices — https://stripe.com/pricing
- [A] Stripe card holds — https://docs.stripe.com/payments/place-a-hold-on-a-payment-method

### Could not verify
- No Anthropic text names a product like ours. Nobody at Anthropic was contacted.
- Whether and when Anthropic restarts the separate credit for `claude -p`.
- Conductor's $50 Pro price (search summary only). Fiverr prices (snippets).
- Shopify's official position on apps that upload a whole theme (one community thread).
- Sidekick limits per plan and who has Canvas access.
- Sacra numbers are estimates.
- Stripe's fee on a cancelled card hold.
- The Sonnet 5.5 cache-read price in our engine against a real invoice.
- What agencies will pay for this exact job. No public data exists.

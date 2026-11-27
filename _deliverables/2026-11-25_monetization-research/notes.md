# Raw notes: Vibeport monetization research (2026-11-25)

These are working notes. The clean report text went back to the main session in the research agent's final message. The agent's file guard did not let it write `REPORT.md` here, so the main session must save that text as `REPORT.md` in this folder.

## How the research was done

- Date of all checks: 2026-11-25.
- Marks used in these notes and in the report:
  - **[A]** = I opened the page and read the text myself (raw page text or the page fetch tool).
  - **[B]** = a research helper (a sub-agent in this session) opened the page. The fetch tool gives a summary of the page, so treat exact figures as "as read".
  - **[S]** = search snippet only. The page was not opened.
  - **[NV]** = not verified.
- Nothing was signed up for, bought, submitted or sent. Only public pages were read.
- Internal files read first: `reports/Desktop app licensing and distribution.md`, all 9 files in `research_notes/Desktop app licensing and distribution/`, `site/index.html` (pricing and FAQ), `TODO.md`, and the text of `_deliverables/2026-10-01_monetization-plan/report.html`.
- Code looked at (read-only, two greps): `engine/src/models.ts` (rate table), `server/claude-connect.ts` (how the desktop app starts Claude Code).

## 1. Anthropic: exact wording (all [A], fetched 2026-11-25)

### 1.1 Claude Code "Legal and compliance" page
URL: https://code.claude.com/docs/en/legal-and-compliance

Section "Can customers offer Claude Code in their products?":

> Unless we've mutually agreed otherwise, preinstalling or running Claude Code in your products or services (e.g. in hosted sandboxes or other agent infrastructure) requires agreeing to our Commercial Terms of Service and complying with the conditions below:
>
> * **The Claude Code binary must not be modified.** Claude Code must be installed and run as published by Anthropic, and customers may not remove, disable, or restrict any authentication method built into it (including methods that permit signing in with a Claude account or the user's own API key).
> * **Customers may not pay for, resell, or intermediate Claude usage on their end users' behalf.** Each end user must authenticate with their own Anthropic API key, Claude subscription plan credentials, or 3P inference provider credential (Amazon Bedrock, Google Cloud's Agent Platform, Microsoft Foundry). That usage is billed directly to the end user under their own agreement with Anthropic or, for third-party inference providers, with the applicable provider.

> **Using the Claude Code name and logo.** You can accurately say, in plain text, that your product has Claude Code preinstalled or that it runs Claude Code. But you can't use the Claude Code or Anthropic names or logos as part of your own product, feature, or company name, in your own logo, or in a way that suggests Anthropic built, endorses, or is partnered with your product.

Section "Acceptable use":

> Claude Code usage is subject to the Anthropic Usage Policy. Advertised usage limits for Pro, Max, and Ultra plans assume ordinary, individual usage of Claude Code and the Agent SDK.

Section "Authentication and credential use":

> * **OAuth authentication** is intended exclusively for purchasers of Claude Free, Pro, Max, Ultra, Team, and Enterprise subscription plans and is designed to support ordinary use of Claude Code and other native Anthropic applications.
> * **Developers** building products or services that interact with Claude's capabilities, including those using the Agent SDK, should use API key authentication through Claude Console or a supported cloud provider. Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users. Moreover, developers may not collect, store, or intermediate Claude.ai credentials or session tokens — sign-in to a Claude account must complete through Anthropic's own flow.
>
> This does not restrict how customers provision and manage their own API keys or third-party inference provider credentials — for example, configuring an API key in a development environment, secrets manager, or machine image for use by the customer's own authorized users — provided the resulting usage is billed to the key owner under their agreement with Anthropic (or the applicable provider) and is not resold or intermediated as described above. Nor does it prevent an end user from signing in to the unmodified Claude Code binary with their own Claude subscription, including where a platform hosts Claude Code as described under *Can customers offer Claude Code in their products?* above.
>
> Anthropic reserves the right to take measures to enforce these restrictions and may do so without prior notice.
>
> For questions about permitted authentication methods for your use case, please contact sales.

### 1.2 How that page changed in 2026 (Wayback Machine snapshots, [A])
Snapshot URL form: `https://web.archive.org/web/<timestamp>/https://code.claude.com/docs/en/legal-and-compliance`

- 2026-02-21 snapshot: "OAuth authentication (used with Free, Pro, and Max plans) is intended exclusively for Claude Code and Claude.ai. Using OAuth tokens obtained through Claude Free, Pro, or Max accounts in any other product, tool, or service — including the Agent SDK — is not permitted and constitutes a violation of the Consumer Terms of Service."
- 2026-04-21, 2026-06-16, 2026-08-04, 2026-08-16 snapshots: that sentence is gone. New first sentence: "OAuth authentication is intended exclusively for purchasers of Claude Free, Pro, Max, Team, and Enterprise subscription plans and is designed to support ordinary use of Claude Code and other native Anthropic applications." No "Can customers offer Claude Code" section yet.
- 2026-08-30 snapshot and later: the section "Can customers offer Claude Code in their products?" and the sentence "Nor does it prevent an end user from signing in to the unmodified Claude Code binary with their own Claude subscription…" are present.
- So Anthropic added the explicit permission between 16 and 30 August 2026. The rule became more permissive for our case during 2026, not stricter.

### 1.3 Claude Agent SDK overview
URL: https://code.claude.com/docs/en/agent-sdk/overview

> Unless previously approved, Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products, including agents built on the Claude Agent SDK. Use the API key authentication methods described in the Quickstart instead.

Also: "Use of the Claude Agent SDK is governed by Anthropic's Commercial Terms of Service, including when you use it to power products and services that you make available to your own customers and end users".
Also: "To drive the same agent loop from a language other than Python or TypeScript, run the CLI as a subprocess with the `-p` flag and `--output-format json`." (So `claude -p` is treated as the Agent SDK path.)

### 1.4 Consumer Terms of Service
URL: https://www.anthropic.com/legal/consumer-terms (page shows "Effective Oct 8, 2025")

- "You may not share your Account login information, Anthropic API key, or Account credentials with anyone else. You also may not make your Account available to anyone else."
- Not allowed: "To develop any products or services that compete with our Services, including to develop or train any artificial intelligence or machine learning algorithms or models or resell the Services."
- Not allowed: "Except when you are accessing our Services via an Anthropic API Key or where we otherwise explicitly permit it, to access the Services through automated or non-human means, whether through a bot, script, or otherwise."
- "Our Commercial Terms of Service govern your use of any Anthropic API key, the Anthropic Console, or any other Anthropic offerings that reference the Commercial Terms of Service."

### 1.5 Usage Policy
URL: https://www.anthropic.com/legal/aup (page shows "Effective Nov 12, 2026")

Under "Do Not Abuse Our Platform":
> Resell, proxy, or otherwise provide access to Claude through unauthorized means, including services that route requests through consumer subscriptions or misrepresent the product or client being used

### 1.6 Commercial Terms of Service
URL: https://www.anthropic.com/legal/commercial-terms (page shows "Effective Jun 17, 2025")

- A.1: "Subject to these Terms, Anthropic gives Customer permission to use the Services, including to power products and services Customer makes available to its own customers and end users ("Users")."
- D.4: "Customer may not and must not attempt to (a) access the Services to build a competing product or service, including to train competing AI models or resell the Services except as expressly approved by Anthropic".

### 1.7 Support article "Use the Claude Agent SDK with your Claude plan"
URL: https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan

Full text of the article today:
> **Update October 7, 2026:** Claude Max, Ultra, and Team plans now include monthly API credits. They cover the Claude API, Claude Managed Agents, and the Claude Agent SDK and `claude -p` when you run them with an API key from your linked Claude Console organization. Nothing changes for your plan: when you're signed in with your Claude plan, the Claude Agent SDK and `claude -p` still draw from your subscription limits.
>
> **Update June 15, 2026:** We've paused the previously-announced changes to Claude Agent SDK usage. For now, nothing has changed: Claude Agent SDK, `claude -p`, and third-party app usage still draw from your subscription limits.

### 1.8 Support article "Monthly API credits for Max, Ultra, and Team plans"
URL: https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans

- Max $100 a month. Ultra $200. Team $20 per Standard seat and $100 per Premium seat, pooled, capped at $500. Pro is not eligible.
- Covers: the Claude API, the Console Playground, Claude Managed Agents, the Claude Agent SDK.
- Does not cover: "Interactive Claude Code in the terminal, IDE, desktop, or web", extra usage, cloud providers, and "Claude usage in third-party apps that's billed through linked billing".
- "Doesn't roll over. Unused credits expire at the end of each billing cycle."
- "If the organization has no other credits, API requests stop until your next monthly credits arrive. Usage is never charged to your Claude plan."
- The user must link a Claude Console organization to claim it.

### 1.9 Support article "Offer linked billing in your platform" (beta)
URLs: https://support.claude.com/en/articles/18467110-offer-linked-billing-in-your-platform and https://platform.claude.com/docs/en/manage-claude/oauth-apps/organization-billing-connections

- "A customer links its Claude Console organization to your platform using OAuth instead of pasting in an API key. Your platform holds a connection ID, not a key. You run Claude for the customer, and we bill the customer directly."
- "Linked billing is in beta." Beta header: `user-profiles-billing-2026-10-01`.
- Covers `/v1/messages` and `/v1/chat/completions`. Not yet: Message Batches, Managed Agents.
- "Claude subscription plans (Pro, Max, Ultra, Team, and Enterprise) can't be linked". Cloud-marketplace customers can't link.
- Monthly API credits from Max/Ultra/Team plans can't pay for linked usage.
- A new app starts in testing: up to 10 test users, each with a monthly limit of $50 or less. "Unless your organization has invoiced billing, you verify your app's domain, and Anthropic reviews the app before it's live."
- Requests run in the platform's organization (our rate limits). Only the billing goes to the customer.
- If the customer can't be billed, the request is refused (402 or 403). We are not billed for it.

### 1.10 Other Anthropic pages
- https://code.claude.com/docs/en/authentication [A]: `claude setup-token` gives a one-year token "for CI pipelines, scripts"; "This token authenticates with your Claude subscription and requires a Pro, Max, Ultra, Team, or Enterprise plan." So Anthropic documents scripted use of Claude Code on a plan. Also: "In non-interactive mode (`-p`), the key is always used when present" (about `ANTHROPIC_API_KEY`).
- https://support.claude.com/en/articles/11145838 [A] "Use Claude Code with your Pro, Max, or Ultra plan": Pro and Max have a five-hour session limit and a weekly limit. Ultra has a weekly limit and (verified accounts) no five-hour limit. "Monthly API credits included with the Max plan can't be used in Claude Code or the Claude apps".
- https://claude.com/pricing [A]: Free $0. Pro $20 a month ($17 a month billed yearly, $200). Max $100 (5x Pro usage, "$100 a month in API credits"). Ultra $200 (10x Pro weekly usage, no 5-hour limit, "$200 a month in API credits"). Team $20/$25 standard seat, $100/$125 premium seat, "Up to $500 per month in pooled API credits".
- https://platform.claude.com/docs/en/about-claude/pricing [A]: Opus 5.5 $4 in / $20 out / cache read $0.20 / 5-min cache write $5. Sonnet 5.5 $2 / $10 / cache read **$0.10** / $2.50. Haiku 5.5 $0.10 / $0.50 / $0.01 (prompts up to 100K tokens). Footnote: "Cache hits and refreshes on Claude Opus 5.5 and Claude Sonnet 5.5 are priced at 0.05x the base input price."
  - **Mismatch found:** `engine/src/models.ts` uses cache read $0.20 for Sonnet 5.5 (comment says "Verified 2026-10-14"). Anthropic's page today says $0.10. Cache reads are 45–60% of a build. If the page is right, a Sonnet-built large site costs about $40, not about $60. Check one real invoice.

## 2. Timeline of Anthropic enforcement, 2026

- 2026-01-09: Anthropic "tightened our safeguards against spoofing the Claude Code harness" (Thariq Shihipar). OpenCode's use of Claude plan logins stopped working. Some accounts were banned by the abuse filter, then un-banned. The article points to the official Claude Code client or the API as the allowed routes. — VentureBeat, 2026-01-09, https://venturebeat.com/technology/anthropic-cracks-down-on-unauthorized-claude-usage-by-third-party-harnesses [A]
- 2026-02-19/20: the legal page got the "any other product, tool, or service — including the Agent SDK" sentence. OpenCode removed Claude Pro/Max support; its commit message cited "anthropic legal requests". Shihipar: "Third-party harnesses using Claude subscriptions create problems for users and are prohibited by our Terms of Service". — The Register, 2026-02-20, https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access [A]
- 2026-04-04, 12 pm PT: Pro and Max plans stopped covering third-party harnesses such as OpenClaw. Options: pay-as-you-go "extra usage" or an API key. Boris Cherny (Head of Claude Code): "our subscriptions weren't built for the usage patterns of these third-party tools." One-time credit equal to one month of the plan, claim by April 17. — VentureBeat, 2026-04-03, https://venturebeat.com/technology/anthropic-cuts-off-the-ability-to-use-claude-subscriptions-with-openclaw-and [A]
- By 2026-04-21: the strict February sentence was removed from the legal page (Wayback, see 1.2).
- 2026-05-13/14: Anthropic announced: "Starting June 15, programmatic usage gets its own dedicated budget instead." and "Your subscription limits don't change, they're now reserved for interactive use." Programmatic = Agent SDK, `claude -p`, third-party tools. Credit equal to the plan price (Pro example: $20). No rollover. Overage at API rates through extra usage. — The Register, 2026-05-14, https://www.theregister.com/ai-ml/2026/05/14/anthropic-tosses-agents-into-the-api-billing-pool/5240748 [A]. Max amounts ($100 and $200) come from secondary reports [S].
- 2026-06-15: Anthropic paused that change (support article 1.7). The Decoder, 2026-06-16: "Nothing changes for now," Anthropic said by email (article is paywalled after the intro) https://the-decoder.com/anthropic-backs-off-unpopular-billing-overhaul-as-price-war-with-openai-looms/ [A, partial]. The New Stack article returned HTTP 403 [S].
- 2026-06-15: Conductor (runs Claude Code for the user): Anthropic said the changes are "delayed indefinitely"; users "can keep using their Claude plan" in Conductor; Conductor will "continue working with the Anthropic team". https://conductor.build/blog/claude-subscription-update [A]
- Between 2026-08-16 and 2026-08-30: Anthropic added "Can customers offer Claude Code in their products?" (see 1.2).
- 2026-10-07: monthly API credits for Max, Ultra and Team (1.8). Linked billing beta header is dated 2026-10-01 (1.9).
- 2026-11-12: current Usage Policy effective date (1.5).
- Enforcement found: only against tools that put a Claude plan login into their own harness (OpenCode, OpenClaw). No case found of action against a tool that starts the official Claude Code program with the user's own sign-in. [NV beyond the searches done]

## 3. What the desktop app does today (read-only look at the code)

- `server/factory/runner.ts` (lines 212, 603–604): a build starts the installed `claude` program with `['-p', '/clone-theme', '--model', model, …, '--output-format', 'stream-json', '--verbose']`. `server/claude-connect.ts` (line 97) tests the connection with `claude -p … --output-format json`. So builds use non-interactive mode (`claude -p`). This is the exact path the paused May 2026 change targeted.
- Same file: supports `ANTHROPIC_API_KEY` (API key mode exists) and starts `claude login` in a pseudo-terminal. To check: this path must only start Anthropic's own sign-in and must never read or keep the token.
- `engine/`: our own agent for the web version. It reads `ANTHROPIC_API_KEY` and calls the Claude API. This is the normal Commercial Terms route.

## 4. OpenAI does the opposite (for contrast)

- v0 docs, "ChatGPT" page, lastUpdated 2026-11-24 [A]: "ChatGPT Plus, Pro, and Business users can build in v0 with their ChatGPT plan. Once connected and enabled, eligible AI responses count towards your ChatGPT plan instead of using v0 credits." and "You still need a v0 credit balance when using your ChatGPT plan. Every request carries a small platform fee, and some features always use v0 credits." https://v0.app/docs/chatgpt
- OpenAI help: Sign in with ChatGPT; plan use in commercial apps needs Go, Plus, Pro or Business; "launched with a limited set of partners"; the app "may charge separately for its subscription, infrastructure, services, or premium features." https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites [A]
- Devin/Windsurf pricing lists "Use your ChatGPT plan" on Pro, Max and Teams. https://devin.ai/pricing [A]
- So: one big builder (v0) does let users bring an AI plan, through OpenAI's approved programme, and still charges a platform fee. Anthropic has no such programme for Claude plans; its route is linked billing for API (Console) customers.

## 5. AI builders: helper report, condensed ([B] unless marked)

**Lovable**
- Pro $25/mo or $250/yr, Business $50/mo or $500/yr, for the 100-credit tier; tiers up to 10,000 credits (Pro $2,250/mo). https://docs.lovable.dev/introduction/subscription-plans
- Credit cost examples: 0.50 change a button colour; 1.20 add authentication; 2.00 landing page with images; Plan mode 1 credit per message. Unused monthly credits roll over while subscribed; they expire 2 months after issue (monthly plans). https://docs.lovable.dev/introduction/plans-and-credits [A for these lines]
- Top-ups: Pro $15 per 50 credits, Business $30 per 50; valid 12 months. https://docs.lovable.dev/introduction/credit-top-ups
- FAQ [A]: "Subscription fees and credits are non-refundable, except where the law requires a refund." "Unused monthly plan and rollover credits are frozen rather than refunded". "Your account includes 10 free fixes… Each free fix becomes available again 24 hours after you use it. After you have used all 10, Try to fix is treated as standard build usage". https://docs.lovable.dev/introduction/faq
- Unlimited workspace members; priced by credits, not seats.
- Partner: Experts track 10% commission on Business plans [S].
- Complaints: DesignRevision survey of 200+ discussions (Jan 2025–Feb 2026): credit cost is in 60% of negative reviews; "like a slot machine". https://designrevision.com/blog/why-developers-switch-from-lovable-survey-results
- Money: $400M ARR Feb 2026 (TechCrunch 2026-03-11, https://techcrunch.com/2026/03/11/lovable-says-it-added-100m-in-revenue-last-month-alone-with-just-146-employees/). Sacra [A]: est. $600M annualized Sept 2026; Series C Aug 2026 $400M at $13.3B; gross margin 36% in May 2025, target 65% in H2 2026. https://www.sacra.com/c/lovable

**Bolt.new**
- Free 1M tokens/mo. Pro from $25/mo (10M tokens). Teams $30 per member. https://bolt.new/pricing
- Unused paid tokens roll over, valid two months. Token reloads "do not expire". On cancel you lose all tokens at cycle end. https://support.bolt.new/account/tokens
- "Bolt subscriptions are non-refundable". https://support.bolt.new/account-and-subscription/billing
- Complaint: HN "10M tokens gone, no response" https://news.ycombinator.com/item?id=46321594
- Money: Sacra est. $40M ARR March 2025, gross margin about 40% May 2025. https://sacra.com/research/bolt-new

**v0**
- Plus $30/user/mo, Business $100/user/mo; Premium $20 being sunset. Credits in dollars; token price by model. Unused monthly credits "roll over and expire after 65 days". Bought credits expire after 1 year. https://v0.app/docs/pricing
- ChatGPT plan connection: see section 4 [A].
- Complaints after the May 2025 token pricing change; Vercel: "we will not be reverting this change" [S]. https://community.vercel.com/t/updated-v0-pricing/10612

**Replit**
- Core $20/mo ($20 credits), Pro $100/mo ($100 credits). https://replit.com/pricing
- Effort-based pricing; "Replit AI usage charges are non-refundable" because "each charge reflects compute that Replit already used to run your tasks." https://docs.replit.com/help/billing-and-refunds
- Core credits don't roll over; Pro credits roll over two months. Top-ups expire after six months. https://docs.replit.com/help/pricing-and-plans
- Complaints: The Register 2025-09-18, users with $1k weeks. https://www.theregister.com/2025/09/18/replit_agent3_pricing/
- Money: Sacra [A]: est. $525M annualized April 2026; "gross margins have fluctuated between 36% and negative 14% in 2025"; flat $0.25 checkpoint replaced by effort-based ("as little as $0.06", complex "multiple dollars"). https://sacra.com/research/replit

**Base44 (Wix)**
- Starter $16, Builder $40, Pro $80, Elite $160 per month on annual billing (100 / 250 / 500 / 1,200 message credits). https://base44.com/pricing
- Monthly credits expire at reset. No separate top-ups sold. "Credits aren't refunded for tool behavior or AI mistakes." https://docs.base44.com/Account-and-billing/Credits
- Money [A]: Wix press release 2026-11-10: "Base44 now nearing $250 million of ARR"; "Base44 achieved 58% non-GAAP gross margin in Q3, a significant improvement from near-zero in Q1"; driven by "our proprietary AI model, Base 1". https://www.wix.com/press-room/home/post/wix-reports-third-quarter-2026-results

**Emergent**
- Standard $20/mo (100 credits), Pro $200/mo (750 credits). Monthly credits don't roll over. "Top-up credits never expire." https://emergent.sh/pricing, https://help.emergent.sh/plans-and-credits
- Money: Sacra est. about $100M ARR Feb 2026; heavy use of Claude (page has errors, weak). https://sacra.com/research/emergent

**Others**
- Firebase Studio: being shut down; no new workspaces since 2026-06-22; shutdown 2027-03-22. https://firebase.google.com/docs/studio/migrating-project
- Framer: AI credits by plan (Free 500/day, Basic 1,000/mo, Pro 3,000/mo), packs of 1,000. https://www.framer.com/blog/ai-credits-simpler-plans-and-lower-prices/
- Webflow: AI credits in every Workspace plan from 2026-05-13; add-on 2,000 credits for $25/mo [S].
- Wix Harmony: included in Wix plans [S].
- Shopify Sidekick: "Sidekick is included with your Shopify plan. Features and usage limits vary by plan." https://www.shopify.com/ai

**Economics articles**
- TechCrunch 2025-08-07: Windsurf margins "very negative"; "Margins on all of the 'code gen' products are either neutral or negative." https://techcrunch.com/2025/08/07/the-high-costs-and-thin-margins-threatening-ai-coding-startups/
- Cursor, "Clarifying our pricing": "We will refund any unexpected charges you may have incurred for usage over the past 3 weeks." https://cursor.com/blog/june-2025-pricing
- Intercom Fin [A]: "$0.99 per outcome"; "Never pay if Fin can't answer."; "$49/month minimum, which includes 50 outcomes" with an existing helpdesk. https://fin.ai/pricing

## 6. Bring-your-own-AI tools: helper report, condensed ([B] unless marked)

- Cursor: Free, Plus $8, Premium $30, Super $100, Ultra $200, Teams $30+/user. Own API keys work for chat models only; Tab and Agent need Cursor. https://cursor.com/pricing, https://cursor.com/help/models-and-usage/api-keys
- Windsurf/Devin: Pro $20, Max $200, Teams $80; "Use your ChatGPT plan" [A]. https://devin.ai/pricing
- Cline: free open source; money from Enterprise (SSO, audit, RBAC). "We don't resell AI inference." https://cline.bot/pricing, https://cline.bot/blog/the-economic-realities-of-commodity-subscription-models
- Roo Code: shut down (announced 2026-04-21, repo archived 2026-05-15). Source is a competitor page: https://kilo.ai/compare/roo-code-shutdown-roomote. Reason not stated [NV].
- Kilo Code: free extension; Teams $15/user/mo; credits at provider rates plus a 5% fee on credit purchases. https://kilo.ai/pricing
- Zed [A]: Personal $0 "Unlimited use with your API keys or external agents like Claude Agent, Codex CLI, and more"; Pro $10; Business $30/seat; "Zed Pro bills at API list price +10% for hosted usage." https://zed.dev/pricing
- Warp: Free with own key; Build $20; Business $50/user. https://www.warp.dev/pricing
- Raycast: Pro $10/mo includes "Bring Your Own Key". https://www.raycast.com/pricing
- Aider, Goose, opcode (AGPL), Claude Squad, Happy (MIT): free. https://aider.chat/, https://github.com/winfunc/opcode, https://happy.engineering
- T3 Code: "has no paid tier and will not monetize usage" (secondary summary) [S].
- Conductor: runs Claude Code on the Mac; "can use the bundled Claude Code binary or a configured system Claude Code binary"; uses an API key or an existing Claude plan sign-in [A] https://www.conductor.build/docs/reference/harnesses/claude-code. Price: Free $0 local with own plans and keys, Pro $50/mo for cloud workspaces [S; my direct fetch of the pricing page showed no prices]. $22M Series A [B] https://www.conductor.build/blog/series-a
- cmux [A]: free and open source; Pro $50/mo ($480/yr) for cloud VMs and the iOS app; Max $200; Team $60/user. https://cmux.com/pricing
- Nimbalyst (was Crystal): Individual $0 "you bring your own AI access"; Teams $20/user/mo. https://nimbalyst.com/pricing
- Vibe Kanban [A]: shutdown post dated 2026-04-10: "the vast majority are free users and we couldn't find a business model that we could get excited about." "Refunds have been issued for any invoices paid in the last 30 days, and subscriptions terminated." https://vibekanban.com/blog/shutdown. Paid tier was Pro $30/user/mo [B].
- OpenClaw: software free; users now pay their own API bill or extra usage, plus hosting [S].
- Vertical / non-dev tools where the user brings the AI key: TypingMind one-time $39 / $79 / $99 [S]; Msty $149/user/yr or $349 lifetime https://msty.ai/pricing/; BoltAI one-time $59–$239 https://boltai.com/pricing; AI Engine Pro (WordPress) from $59/yr https://meowapps.com/ai-engine/; Uncanny Automator $20–60/mo https://automatorplugin.com/pricing/; n8n self-hosted Business EUR 667/mo https://n8n.io/pricing/.

Patterns (my reading):
- Core of most bring-your-own tools is free.
- Paid solo tiers: about $8–$20 a month. Team seats: $15–$35.
- $50+ a month only where the vendor adds hosted compute (cmux, Conductor, Warp) or company controls (SSO, audit).
- A pure wrapper over the user's Claude sign-in has weak pricing power (Vibe Kanban closed; Happy, opcode, T3 Code are free).

## 7. Shopify side and competitors: helper report, condensed ([B] unless marked)

**Closest tools**
- Fudge [A]: AI writes native theme code as drafts. Basic $79/mo (100,000 credits), Growth $189, Pro $349, Scale $700. A new landing page uses about 30,000–100,000 credits. Credits don't roll over. 5-day trial. 20% off yearly. https://www.fudge.ai/pricing
- Instant: Starter $31, Pro $79, Business $199 per month; Figma plugin; theme sections. https://instant.so/pricing
- Replo: Starter $99/mo and Pro $499/mo on annual billing; "14-day money-back guarantee". https://replo.app/pricing
- PageFly $24 / $99 / $299. GemPages $29 / $59 / $199. Shogun $39 / $199 / $499. (App Store listings.)
- SuperDesign: turns its own HTML exports into a full Shopify theme with the user's IDE AI; no price shown. https://superdesign.dev/docs/features/canvas/create-shopify-theme
- react-liquid-theme (npm, MIT, free): generates theme files from React components [S].
- Lovable + Shopify [A]: Lovable builds the storefront; "Shopify handles payments, inventory, and logistics"; "real store URL will be your lovable.app or your custom domain". Not a theme; no theme editor. https://docs.lovable.dev/integrations/shopify
- Shopify itself: Sidekick block generation works on every Theme Store theme since 2025-12-10 https://changelog.shopify.com/posts/ai-block-generation-for-all-theme-store-themes; theme generation in "Canvas" for stores that have access [A] https://help.shopify.com/en/manual/online-store/themes/theme-generation; Shopify Dev MCP is free https://shopify.dev/docs/apps/build/devmcp.
- No tool found that turns a Lovable/Bolt/v0 React export into a full editable theme with a public price.

**People**
- Fiverr "Lovable to Shopify" gigs: about $50 (1 day) to $400–600 (3 weeks) [S].
- One freelancer's public fixed offer: Figma to Shopify theme, $2,000, 21 business days, up to 6 templates. https://karangoyal.cc/hire/figma-to-shopify-theme
- Earlier data (2026-11-19): Freelancer.com average bid $481; PeoplePerHour $370 for 2 pages; Fiverr $1,100 for 5 pages in 21 days; freelancers $3,000–6,000; agencies $15,000–35,000.

**Shopify rules**
- App revenue share [A]: "You keep 100% of your first $1,000,000 USD in lifetime gross app revenue, and 85% of earnings above that." Lifetime, counted from 2025-01-01. "All billing is subject to a 2.9% processing fee and applicable sales tax." $19 one-time registration. "If you distribute your app to multiple merchants, you need to publish it through the Shopify App Store." https://shopify.dev/docs/apps/launch/distribution/revenue-share
- Billing [A]: "All apps published on the Shopify App Store are required to use a Shopify provided billing solution". "Shopify App Pricing doesn't support one-time app purchases." (use the Billing API for those). https://shopify.dev/docs/apps/launch/billing
- Usage charges: `cappedAmount` is the most a merchant is billed in the 30-day cycle. https://shopify.dev/docs/apps/launch/billing/subscription-billing/create-usage-based-subscriptions
- Theme access [A]: "If your app uses public distribution and needs to modify a theme or theme files, then it needs an exemption in addition to the `write_themes` scope." "We occasionally review usage of these scopes, and we might revoke an exemption as a result." https://shopify.dev/docs/api/usage/access-scopes
- Community thread, 2025-09-29 [A]: an app that uploads a modified Horizon theme had its exemption approved, then app review rejected it for "distributing a new theme without going through the Shopify Theme Store". Shopify staff suggested theme app extensions. No resolution shown. One developer's report, not official policy. https://community.shopify.dev/t/clarification-on-theme-api-exemption-for-creating-vs-editing-themes-in-app-review-process/23219
- Partner earnings [A]: from 2026-08-10, a partner who builds and transfers a store earns 20% of the subscription fee plus 0.1% of eligible online GMV for 4 years. https://help.shopify.com/partners/help-support/faq/earnings
- Theme Store: 15% revenue share; themes derived from Dawn or Horizon are not accepted. https://shopify.dev/docs/storefronts/themes/store/requirements

**Pay-per-migration reference**
- LitExtension: from $19 per project by entity count; free demo; 30-day money-back guarantee. https://litextension.com/pricing.html

## 8. Agency and white-label price references ([A])

- Duda: Basic $25, Team $39, Agency $69 (4 sites), White Label $199 per month; extra sites from $14/mo. https://www.duda.co/pricing
- GoHighLevel: $97, $297 (unlimited sub-accounts), $497 ("SaaS mode with unlimited reselling") per month; "you can 'rebill' these costs to your clients, often adding a markup". https://www.gohighlevel.com/pricing
- Relume: Starter from $18, Pro from $40, Team from $36 per month (3 users minimum). https://www.relume.ai/pricing

## 9. Payments ([A])

- Stripe: 2.9% + 30¢ per successful domestic card charge; +1.5% international; Billing 0.7% of billing volume; Managed Payments 3.5% on top; disputes $15. https://stripe.com/pricing
- Hold and capture: Checkout supports `payment_intent_data[capture_method]=manual`. "Usually, an authorization for an online card payment is valid for 7 days." Visa merchant-initiated: 5 days. A partial capture releases the rest. https://docs.stripe.com/payments/place-a-hold-on-a-payment-method. Whether Stripe charges any fee on a cancelled hold: not stated on that page [NV].

## 10. Margin arithmetic (plain Stripe, US card)

Stripe fee: $99 → $3.17. $149 → $4.62. $299 → $8.97. $499 → $14.77. $899 → $26.37. $1,000 → $29.30. $2,500 → $72.80. Subscriptions add 0.7%: $79 → $3.14. $199 → $7.46. $499 → $18.26.

Our AI cost (owner's guide): small $12–25 (mid $18.50), medium $28–50 (mid $39), large $55–85 (mid $70).

- Credits at ×3: Starter pack profit $62.50 (63%); Growth $180.03 (60%); Agency $512.63 (57%). If we refund 1 failed build in 3: about 47%. If 1 in 2: about 30%.
- Per site at $149 / $299 / $499:
  - Expected case (mid cost, one free re-run in every three builds, so cost × 1.33): cost $24.7 / $52.0 / $93.3; profit $119.7 (80%) / $238.0 (80%) / $390.9 (78%).
  - Bad case (top of the cost range, every build runs twice): cost $50 / $100 / $170; profit $94.4 (63%) / $190.0 (64%) / $314.2 (63%).
- Prepaid balance: $1,000 → $1,200 value: profit about $755 (75%) expected, $563 (56%) bad. $2,500 → $3,250: $1,842 (74%) expected, $1,322 (53%) bad.
- Desktop plans: $79 → $75.86 kept (96%). $199 → $191.54. $499 → $480.74. Yearly $756 → $728.48. $1,908 → $1,839.01.
- Own-AI per-site fee (linked billing idea) $79 / $149 / $249: about 97% kept.
- Managed Payments would take 3.5 points more on every line. International cards 1.5 points more.

## 11. Not verified, or weak

- No statement from Anthropic names a product like ours. Nobody at Anthropic was contacted.
- Whether and when the separate "programmatic" credit comes back. Anthropic gave no date.
- Conductor Pro $50 (search summary of the official page only).
- The New Stack article on the pause (HTTP 403). The Decoder article is paywalled after the intro.
- The exact day in January 2026 when the block started.
- Fiverr prices (snippets; Fiverr blocks page reads).
- Shopify's official position on apps that upload a whole theme (one community thread only).
- Sidekick usage limits per plan. Who has Canvas access.
- Sacra figures are estimates. Only Wix publishes a margin (Base44).
- Stripe fee on a cancelled hold.
- The Sonnet 5.5 cache-read price mismatch needs a check against a real Anthropic invoice.
- Roo Code shutdown reason; Continue's status; TypingMind prices (snippets).
- No public data on what agencies will pay for this exact job. The prices in the report are a proposal to test.

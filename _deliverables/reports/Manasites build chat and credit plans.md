# Chat Edits Make Monthly Credit Plans Work

Manasites can build the in-workspace preview, the build chat and the monthly credit plans mostly from code it already has, but each feature has one hard limit that sets its design. **Shopify blocks a plain iframe of the draft theme**, so the web app must show server-made pictures of the preview (screenshots after each change first, a live picture stream later), and only the desktop app can show the real page. **"Nothing changes without a yes" must be a code rule, not a prompt rule**: each message starts a read-only AI run that writes a plan, the server stores the plan, the Approve button calls a confirm route, and a second run can write only the files that the plan named. Chat sessions go in Postgres, images and undo snapshots go in the build's folder, and each AI run places its own small credit hold on the user's account. An accepted edit then costs about **65–95 credits ($0.65–$0.93) at markup ×3**; this is an estimate, because nobody has run a chat edit yet. Monthly plans need a Stripe subscription, a credit grant on each paid invoice and one new ledger feature: credits that expire. A suggested ladder is **$20 = 2,000 credits, $50 = 5,500, $100 = 12,000 and $250 = 30,000**, at 100 credits per dollar of list value. On that scale the measured small shop used 633 credits and the measured rich 10-page shop used 2,340, so the $20 plan pays for small sites and edits, not for one rich site. The work is about **47–63 developer days** in four phases after the owner's decisions. The first decision is the price level: credits at ×3 sell a site for about $6–$52, and the per-site list shown to Patrick on 2026-12-05 starts at $99.

**Words in this report.** A *credit* is the unit the customer sees; this report uses **100 credits = $1 of list value**, and the ledger still stores dollars. A *plan credit* comes with a monthly plan and expires. A *top-up credit* is bought once and never expires. A *run* is one AI engine session. A *hold* reserves credits when a run starts, and a *charge* takes them when it ends. A *proposal* is the stored plan that the user approves. Costs marked "measured" come from AI logs of test builds; costs marked "estimate" are arithmetic on list prices or on a tier model. Local code facts are cited as `file:line` in the `themebot-desktop` folder.

**State on 2026-12-05.** The credit markup default in code is ×3 (`cloud/src/config.ts:255-256`); `docs/HOSTED.md:196` and `docs/UI_CONTEXT.md:900` still say ×2 and are stale. In-app card top-ups ($25, $50, $100, $250 or any amount from $10 to $1,000) are built locally and not deployed (`TODO.md:134-135`; `cloud/src/billing/topups.ts:1-12`).

## Shopify blocks the iframe, so the web preview is a picture

### Three separate blocks stop a framed preview

The build page today is one column in a full-screen side panel, up to 1,400 px wide, with four tabs: Overview, Compare, Still different and Live code (`src/factory/JobDetail.tsx:582-584`, `:666-672`; `docs/UI_CONTEXT.md:210`). It has no chat and no embedded preview. The only preview is a link that opens `<store>/?preview_theme_id=<id>` in a new browser tab, and a theme-zip build has no preview link at all (`src/factory/JobDetail.tsx:24-30`, `:82`; `docs/UI_CONTEXT.md:463`). The Compare tab shows still screenshots from the quality check, not a live page (`src/factory/CompareView.tsx:4`).

An iframe is the obvious fix, and it fails for three reasons. First, Shopify staff confirmed that frame protection "is enabled by default for all online stores"; only Shopify Support can turn it off, for one store at a time, and never for checkout or the admin ([Shopify Community](https://community.shopify.com/t/unnecessarily-strict-and-uncustomizable-http-response-headers-x-frame-options-csp/90216)). The browser checks this header before it loads the frame ([MDN, frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)). Second, the storefront password and the preview session use cookies, and in a cross-site frame these are third-party cookies. Chrome still allows them by default, but Safari, Brave and Chrome Incognito block them, and Firefox partitions them ([MDN, Third-party cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies)). Shopify's own theme editor loops on the password page when third-party cookies are off ([Shopify Community](https://community.shopify.com/t/cannot-edit-my-storefront-when-password-enabled/264831)). Third, "Dev stores are always password protected", so every Manasites build store shows a password page first ([shopify.dev, dev stores](https://shopify.dev/docs/storefronts/themes/tools/development-stores)).

Shopify's official share links do not solve this. A visitor preview link lasts 2 days and a merchant link 30 days, and a person makes them in the preview bar ([Shopify Help Center](https://help.shopify.com/en/manual/online-store/themes/adding-themes)). The research found no public API that creates one. Manasites' own app also blocks frames today: its Content-Security-Policy allows `frame-src` for YouTube only (`server/index.ts:43`).

### Screenshots first, a live stream second, the real page only on desktop

| Option | Web app | Desktop | Cost | Risk |
|---|---|---|---|---|
| Plain iframe of the store | No | No | n/a | n/a |
| Screenshots after each change | Yes | Yes | Low | Low |
| Live picture stream | Yes | Yes | Medium | Low |
| Named pop-up window | Yes | Yes | None | None |
| Electron `WebContentsView` | n/a | Yes | Low | Low |
| Own reverse proxy | Yes | Not needed | High | High |
| `shopify theme dev` as proxy | Hard | Yes | Medium | Medium |

**For the web app, ship still screenshots first.** After each upload to the draft theme, the server opens the preview URL in headless Chrome, types the stored storefront password, and saves one desktop and one phone picture. Every part exists. The quality check already opens `?preview_theme_id=` pages and passes the password page (`templates/factory/qa/qa-shared.mjs`, functions `handlePassword` and `openShopify`). The password is stored encrypted per build (`server/factory/routes.ts:576-591`). Account-scoped screenshot routes exist (`server/factory/routes.ts:841-866`), and the app's CSP already allows the pictures (`img-src 'self' data: https:`, `server/index.ts:43`). The URL should carry `pb=0`, which hides Shopify's preview bar ([shopify.dev changelog](https://shopify.dev/changelog/the-ab-cookie-will-no-longer-be-set)). Pictures are also what Shopify uses: its connector for Claude shows theme edits as screenshots in the chat ([Shopify Help Center](https://help.shopify.com/en/manual/ai-powered-tools/connecting-ai-tools/shopify-connector-for-claude)), and in Canvas "Sidekick takes screenshots to inspect its work" ([Shopify News](https://www.shopify.com/news/introducing-canvas)).

**Then add the live stream.** Manasites already has a managed browser "streamed into the app via CDP screencast over WebSocket", with the note "Disabled in production, localhost-only" (`server/browser.ts:1-6`; `src/BrowserPane.tsx:1-3`). With the stream, the user scrolls and clicks the draft theme inside the workspace, and it works in every browser because the Shopify session stays on the server. To run it in production it needs one browser context per build, an allow-list for the build's store host, an idle timeout and a cap on live sessions. Nobody has measured the memory of one live page on the Manasites server, and the screencast commands are marked experimental in the protocol ([ChromeDevTools protocol source](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/Page.pdl)). Measure first, then decide the session cap.

Until the stream exists, keep one real page for users who want to click: an "Open live preview" button that opens a named pop-up window, which the app loads again after each change. A pop-up is a top-level page, so it has no frame or cookie problem, but it is not inside the workspace. In the desktop app the answer is cleaner. An Electron `WebContentsView` is a separate top-level page, so frame headers and third-party cookie rules do not apply, and Electron recommends it over `<webview>`: "We do not recommend you to use WebViews" ([Electron docs, Web embeds](https://www.electronjs.org/docs/latest/tutorial/web-embeds)). The app ships Electron 44 (`package.json:69`), and its main window already runs with context isolation and a sandbox (`desktop/main.ts:133-144`).

**Hold the reverse proxy.** A proxy that removes the frame headers gives a real page in the web app, but Shopify's API Terms forbid a developer to "circumvent technological measures or access authorization requirements" (clause 2.3.7), and no Shopify statement allows or forbids a third-party storefront proxy ([Shopify API License and Terms of Use](https://www.shopify.com/legal/api-terms)). Ask Shopify Partner Support in writing before any proxy work. `shopify theme dev` is not a hosted answer either: in September 2026 it had an open bug where the session on a password-protected store stops after a few requests ([Shopify dev forum](https://community.shopify.dev/t/theme-dev-localhost-session-stops-persisting-on-password-protected-store-when-authenticated-with-theme-access/37878)).

### Chat on the left, preview on the right, with two limits to state

The layout the market has settled on is chat on one side and the preview on the other: "The app editor has 2 main areas: the AI chat on the left, and your app on the right" ([Base44 docs](https://docs.base44.com/Getting-Started/app-editor-overview)), and Lovable's chat is "the panel on the left side of the editor" ([Lovable docs](https://docs.lovable.dev/features/projects/chat)). The Manasites sheet is wide enough for two columns, but that is a new layout; today every large view is a tab (`src/factory/panelModel.ts:164`). On a phone the four tabs are already wider than the screen (`docs/UI_CONTEXT.md:577`), so the phone layout needs `chat` and `preview` as tabs or the chat as a bottom sheet. The preview needs a page picker, a Refresh button and width presets; Shopify Canvas offers Wide, Desktop, Tablet, Mobile and a custom width ([Shopify Help Center, Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/navigating)), and the Manasites check already uses 1440 and 375 px (`src/factory/CompareView.tsx:22`).

Click-to-select comes with the live stream. Shopify wraps each section in `<div id="shopify-section-[id]" class="shopify-section">` ([shopify.dev, Section schema](https://shopify.dev/docs/storefronts/themes/architecture/sections/section-schema)), so a click point maps to a section id, then to the template JSON, then to `sections/<type>.liquid`. The chat can then show the section as a chip in the prompt. Shopify has let merchants click a section and ask Sidekick to change it since 2025-12-10 ([Shopify changelog](https://changelog.shopify.com/posts/customize-your-theme-with-sidekick)).

Two limits belong in the UI text. First, a theme-zip build runs on a Manasites build store, and that store keeps the build only "until ANOTHER build needs the store" (`migrations/008_build_stores.sql:2-4`, `:24-27`). After that, neither the preview nor a chat edit can work for that build. Second, five facts are still unknown and need live tests on a build store, each with the owner's go-ahead: the frame headers a build store sends today, the cookie attributes after the password, whether a visitor preview link skips the password, what `shopify theme preview --json` prints, and whether a named pop-up can be loaded again after it shows a Shopify page.

## The chat plans with read-only tools and applies only approved files

### Shopify applies at once; a plan card is the Manasites difference

Shopify's chat is the model for the look, not for the confirm rule. Sidekick "opens in a panel beside the page, so you can chat and keep working on the page at the same time", takes up to 10 files per message of 15 MB or smaller, and keeps earlier conversations under the conversation title ([Shopify Help: Sidekick set-up](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/set-up)). But in the theme editor Sidekick "applies them immediately" ([Shopify changelog](https://changelog.shopify.com/posts/customize-your-theme-with-sidekick)), and in Canvas "Merchants review changes as they land" ([Shopify News](https://www.shopify.com/news/introducing-canvas)). The safety net is publish-later plus version history, and it is weak: "When Sidekick makes a change, your undo history is cleared" ([Shopify Help: Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/customizing)). The help pages describe no plan or approval step before a theme change. **The owner's rule is stricter than Shopify's own tool, and that is a selling point.** A second one: a theme edited in Canvas opens only in Canvas and its files cannot be downloaded ([Shopify Help: Canvas requirements](https://help.shopify.com/en/manual/online-store/themes/canvas/requirements)), while a Manasites theme stays a normal, portable theme.

The plan-then-build pattern is proven in other builders. "Plan mode never modifies your code", and the plan card has Approve and Skip ([Lovable docs: Plan mode](https://docs.lovable.dev/features/plan-mode)). Emergent's plan card has "Request changes" and "Looks good, let's build it" ([Emergent docs](https://emergent.sh/docs/talk-it-through)). In Base44's Discuss mode "nothing is built until you approve it" ([Base44 docs](https://docs.base44.com/Building-your-app/AI-chat-modes)). In all three, the build mode that acts at once is the default. Manasites should make plan-first the only mode.

The evidence says to confirm once per request, not once per step. Users "approve 97% of permission prompts in Claude Code", and "manual review can become habitual" ([Anthropic blog](https://claude.com/blog/auto-mode-default-in-claude-code)). In a study with 48 participants, 81% preferred confirmation at points inside a task over confirmation only at the end ([arXiv 2510.05307](https://arxiv.org/abs/2510.05307)). The advice for approvals is to "Gate on consequence and reversibility" ([WorkOS blog](https://workos.com/blog/approval-fatigue-agent-governance)). So one plan card covers the whole request, and a second confirm appears only for a short list: delete a section or file, change global settings such as colors, fonts, header or footer, or touch more files than a set number. This research covers coding agents; no controlled study of confirm dialogs for non-technical website owners was found.

The loudest user complaints show what the card must prevent. "AI Studio has repeatedly changed parts of my application that I specifically did not ask it to change", and "Every attempt to correct an AI-created mistake consumes more of the user's quota" ([Google AI developers forum](https://discuss.ai.google.dev/t/ai-studio-s-mistakes-consume-user-quota-users-then-have-to-pay-to-fix-them/179733)). A Cursor user wrote: "I won't keep paying for an Agent that writes first and asks questions later" ([Cursor forum](https://forum.cursor.com/t/bring-back-per-change-apply-inline-diff-review-you-re-throwing-away-your-best-ux-advantage/160856)). And a written rule is not enough: a Replit agent ignored a rule that required permission and wiped a database during a code freeze ([Hackaday](https://hackaday.com/2025/07/23/vibe-coding-goes-wrong-as-ai-wipes-entire-database)).

### What the user sees: questions, one plan card, a result with Undo

The user types an instruction and can paste, drag or attach images. A good start is 4 images per message at 7 MB each, in PNG, JPG or WebP; these numbers are an engineering choice, smaller than the 10 files that Sidekick and Lovable accept ([Lovable docs](https://docs.lovable.dev/features/projects/chat)). The server takes its own screenshot of the current preview and adds it, so the AI sees the page as the user sees it.

Each instruction is checked before any plan. If it is unclear, the chat asks one question at a time, with a suggested answer and a Skip button, as Lovable does with its "Lovable's pick" cards ([Lovable docs](https://docs.lovable.dev/features/projects/chat)). Two or three questions is a sensible limit; no data was found on how many questions users accept. If the user skips a question, the plan card states the assumption. For an attached image, the plan says what the AI read from it ("a fixed left menu, about 240 px wide, with icons and labels"), so the user can correct the reading; no tool documents this step, so it is a proposal. If the request is too large for one run, the chat says so and offers a first slice.

The plan card then shows a plain-language summary, each section or file with its action (change, create, delete) and one line of what changes, and the maximum cost in credits. It has three buttons: Approve, Request changes and Reject. Showing the cost before the click beats the market: Higgsfield shows the total "on the Generate button before you confirm" ([Higgsfield help](https://higgsfield.ai/creator-hub/help-center/credits/what-uses-my-credits)), but "Lovable does not show an upfront credit estimate before a Build mode request runs" ([Lovable docs: Modes](https://docs.lovable.dev/features/modes)). After the apply, the chat shows the real change per file, the credits used, fresh preview pictures and an Undo button. A measured fix step takes about a minute (`_deliverables/2026-12-01_fix-round-data/Manasites-Cost-Cut-Results-2026-12-01.md:69`), so an apply should take about that long; a full check takes 13–20 minutes for 11 pages, so it stays an optional, free step after an edit (`_deliverables/2026-12-02_decision-review/Manasites-Decision-Review-2026-12-02.md:425`).

### Two capped runs replace one waiting agent

The Manasites engine cannot pause for a "yes". It takes one text prompt, runs once and exits, and it stores no session (`engine/src/cli.ts:45-46`, `:101`, `:126`; `engine/src/args.ts:11`, `:31`). Its system prompt says "never ask questions or wait for confirmation" (`engine/src/prompt.ts:42`). It accepts `--permission-mode`, `--allowedTools` and `--disallowedTools` and ignores them (`engine/src/args.ts:30`). A read-only tool set exists (`Read`, `Glob`, `Grep`, `WebFetch`, `TodoWrite`), but only sub-agents of kind `explore` get it (`engine/src/tools/index.ts:57-68`).

The fit is two short runs, shaped like the fix steps that already exist, with the server in between. Reuse the engine and do not add a second agent runtime. The Claude Agent SDK needs about "1 GiB RAM, 5 GiB disk, and 1 CPU per agent" ([Agent SDK hosting](https://code.claude.com/docs/en/agent-sdk/hosting)), and its plan mode still lets shell commands run through a classifier, so plan mode alone is not a hard "no changes" promise ([Agent SDK permissions](https://code.claude.com/docs/en/agent-sdk/permissions)). The pattern to copy from it is the locked-down agent, `allowedTools: ["Read","Glob","Grep"]`, and the rule for long waits: end the process and start again later, do not keep a callback waiting ([Agent SDK user input](https://code.claude.com/docs/en/agent-sdk/user-input)).

One proposal moves through these states: `proposed → confirmed → applying → applied`, with the side exits `rejected`, `superseded`, `expired`, `failed` and `reverted`. The sequence has six steps.

1. **Propose run.** The server starts a run with `Read`, `Glob` and `Grep` only, limited to the theme folders. The request holds no `Write`, `Edit`, `Bash`, `Agent` or network tool. The run ends with a proposal object that a strict JSON schema checks ([Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)); a run with no valid proposal counts as "no proposal".
2. **Store.** The server saves the proposal with an id, the build and theme ids, a hash of each listed file as it is now, a cost ceiling and an expiry time (24 hours is a reasonable start). The server computes the hashes; the model does not supply them.
3. **Wait.** No process waits. The chat shows the plan card.
4. **Confirm.** The "yes" is `POST …/proposals/:id/confirm` from the signed-in owner of the build. The server checks that the proposal is the newest open one, that it is not expired, that every listed file still has its stored hash, that no build, check or fix run is active, and that the credit hold succeeds. One atomic database update moves `proposed → confirmed`, so a double click applies once.
5. **Apply run.** The server snapshots the listed files, then starts a run with `Read`, `Write` and `Edit`. A wrapper rejects every path that is not in the proposal. The model gets no shell and no Shopify token.
6. **Server checks and push.** The server lists every changed file. If a file outside the plan changed, it restores the snapshot and marks the proposal `failed`. It then validates the files, pushes only the changed ones, and restores the snapshot on any failure.

Typed text is never a "yes" on its own authority. If the user types a plain "yes" and exactly one proposal is open, the client can call the confirm route. Any longer text ("yes, but on the left") is a new message; the old proposal becomes `superseded` and a new propose run starts. A model reply can never set `confirmed`. The rule also holds when text inside an image or a theme file tries to redirect the model, because the propose run has no tool that writes. The alternative design, where the AI edits a shadow copy and the user approves an exact diff, removes any gap between plan and result. It loses on three points: a rejected proposal costs the full edit, the user sees no rendered preview before the push, and most customers do not read diffs. Start with plan first and show the real diff after the apply.

The engine needs three additions: a real read-only switch for the main agent, a path allow-list for `Write` and `Edit`, and its own chat instructions through `--append-system-prompt`. Reference images need no engine change at first. The server saves resized copies into the workspace, and the engine's `Read` tool already returns PNG, JPG, GIF and WebP files as images, up to 5 MB each (`engine/src/tools/fs.ts:10`, `:75`, `:87-89`). An image costs `⌈width/28⌉ × ⌈height/28⌉` tokens, so a 1440×900 screenshot is 1,716 tokens ([Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)); a resize to about 1.15 megapixels keeps each image near 1,500 tokens. Because the engine keeps no session, each run must start from the current files, the last few visible messages and a short summary of earlier changes. Do not replay the full history: a 100,000-token history costs about $0.25 on Sonnet 5.5 just to cache again after five idle minutes (calculated from [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)).

### The server alone validates, pushes and restores

The model never holds the Shopify token. The server pushes with `uploadToDraft`, which compares MD5 checksums, uploads only changed files and refuses a theme whose role is `main` (`server/factory/theme-sync.ts:47`, `:71-92`, `:95-119`). The chat path must run that role check before every push, because a customer can publish the build theme in Shopify admin at any time; the chat then stops with a clear message. The chat tools must also be limited to the theme folders, because the workspace root holds an `API.txt` file next to them.

Validation has a gap to close. Before a push, the server should parse the `{% schema %}` JSON of each changed section, parse each changed `.json` file, then run `shopify theme check --fail-level error` on the changed files. The separate schema parse is needed because the `ValidSchema` check is only a warning ([Theme Check checks](https://shopify.dev/docs/storefronts/themes/tools/theme-check/checks)). Today no server code calls Theme Check, and `uploadToDraft` waits 550 ms per file but has no retry on a 429 answer, although the workspace script `push.mjs` has one (`templates/factory/workspace/push.mjs`). One platform risk needs early action: Shopify calls the REST Asset resource legacy ("In most cases, you shouldn't use the Asset resource", [REST Asset resource](https://shopify.dev/docs/api/admin-rest/latest/resources/asset)), and its replacement `themeFilesUpsert` needs "an exemption from Shopify to modify theme files" ([themeFilesUpsert](https://shopify.dev/docs/api/admin-graphql/latest/mutations/themeFilesUpsert)). Request the exemption now.

Undo is a server action with no AI call. Before each apply, the server copies the listed files to a snapshot folder and records each file's hash before and after. "Undo" restores the newest change; "Restore to this point" restores every file changed after an older point. A restore is itself a new change with its own snapshot, so it can be undone, and history is never deleted. Shopify offers no base for this: its Timeline "restores one existing file at a time", has no history for the `assets` folder and "can't recover deleted theme files" ([Shopify Help: editing theme code](https://help.shopify.com/en/manual/online-store/themes/customizing-themes/edit-code/edit-theme-code)). Undo covers theme files only. The chat prompt should therefore limit edits to theme files, and the button text should say that store data and edits made in Shopify's theme editor are not restored.

A build has one writer at a time: a build run, a check or fix run, a manual upload, a chat apply or a restore. The fix and sync routes already answer 409 on a busy build (`server/factory/routes.ts:493-496`, `:502-515`), and `step-service.ts` already runs one request at a time per workspace (`server/factory/step-service.ts:59-65`). The chat adds the same test on its confirm and restore routes, plus a "chat busy" flag that stops a build or fix from starting during an apply. Refuse a propose run on a busy build too, so the user does not pay for a plan that expires.

### Each run places its own hold on the user's credits

Today money moves twice per run: a hold at the start and a charge at the end, `charge = min(hold, engine cost × markup)` (`cloud/src/credits.ts:121-130`). The app keeps one hold per build, takes it from "Budget per build" minus what the build was already charged, and refuses a run under $1 (`server/hosted/holds.ts:51-61`; `server/hosted/billing.ts:66-78`; `server/hosted/accounts.ts:72`). Three of these rules break for chat. A finished build that used its budget cannot start an edit. A $1 minimum is too high for a message that costs about $0.30. And a chat hold stored under the job id would overwrite a build's hold.

The fix needs no change in the Cloud. Each AI run places one hold with a new reference, for example `chat-<session>-<message>-propose` and `…-apply`; `placeHold` is idempotent per account and reference, so a retried request cannot charge twice (`cloud/src/credits.ts:98-115`). The hold comes from the account's free credits, not from the build budget. The engine cap is hold ÷ markup, as for build runs. Each chat run writes its own engine ledger file, because build settlement uses the build ledger's total and would charge chat lines a second time (`server/hosted/billing.ts:142-174`). The run settles at once when it ends, not on the 60-second sweep, so the reply shows the charge. Usage tags such as `chat:propose` and `chat:apply` put the spend on the owner's Usage page, which the project rules require for every AI call. Owner accounts skip credits, as they do for builds (`server/hosted/billing.ts:126-134`).

| Step | Model | AI cost | Credits at ×3 |
|---|---|---|---|
| Plan | Sonnet 5.5 | $0.10 | 30 |
| Apply | Sonnet 5.5 | $0.21 | 63 |
| Accepted edit | Sonnet + Sonnet | $0.31 | 93 |
| Accepted edit | Haiku + Sonnet | $0.22 | 65 |
| Highest possible | Run caps | $1.25 | 375 |

These numbers are estimates for one example, "add a vertical side menu to the header section", from API list prices and assumed token counts ([Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)); real theme files can move them by a factor of two in either direction. The nearest measured value is a Sonnet fix step at $0.08–$0.29 of AI, median $0.12 (`_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:77-89`), which puts a two-run edit at about 50–175 credits. The "highest possible" row is the suggested holds: 75 credits for a plan ($0.25 of AI) and 300 for an apply, the existing $1.00 Sonnet step cap (`server/factory/fix-steps.ts:35-41`). Prompt caching does most of the saving; the same apply run without caching costs $0.59 instead of $0.21. Start with Sonnet for both runs, test Haiku for the plan on real requests, and keep Opus as a retry tier, as fix steps do.

Charge the plan run even when the user rejects the plan; a Lovable Plan mode message costs "one credit, plus the cost of any subagent research" ([Lovable docs: Plan mode](https://docs.lovable.dev/features/plan-mode)), and Replit bills planning "like any other request, even when no code changes" ([Replit docs: AI billing](https://docs.replit.com/billing/ai-billing)). Charge nothing when a run fails before any AI call. Undo is free, and the undone edit stays charged, as at Lovable: "messages you later revert still count" ([Lovable docs: History](https://docs.lovable.dev/features/projects/history)). Framer is the one vendor found that returns credits for a bad result, through a "Mark as Bad" button ([Framer blog](https://www.framer.com/blog/ai-credits-simpler-plans-and-lower-prices/)); that is a good later step.

### Sessions in Postgres, files with the build

Store chat in the web app's Postgres database, in a new migration `009`. Six tables cover it: `chat_sessions`, `chat_messages` (what the user sees), `chat_runs` (one row per AI run, with model, hold reference, AI cost and charge), `chat_attachments`, `chat_proposals` (status, summary, file list, hashes, expiry) and `chat_changes` (snapshot path, files, validation result, push and revert times). `chat_runs` answers "what did this message cost". Every row carries the account id, and another account's build answers 404, as builds do today (`docs/HOSTED.md:76-79`).

The research notes offer a simpler store, one JSON-lines file in the build's workspace with no migration. Postgres is the better choice for three reasons. The confirm step needs an atomic status update. The owner asked for sessions "stored on the server", and the database is what the deploy rule backs up (`pg_dump`), while no rule was found for how long workspaces are kept. And a settings-row store rewrites its whole value on each change. The cost is a migration, which needs the owner's OK before a deploy and must be idempotent, because all migrations run on every boot (`server/db.ts:122-124`).

Images and snapshots stay files, in `factory/chat/…` inside the account's build folder and outside the theme folders, so the theme upload and the theme zip never pick them up. Image upload needs its own small route: check the real type from the bytes, re-encode, strip metadata, reject SVG, and serve the file only through a route that checks the account. Send images to the AI as base64, not through the provider's Files API, because those files "are not scoped to an end user, conversation, or session" ([Files API](https://platform.claude.com/docs/en/build-with-claude/files)). The privacy text must say that reference images go to the AI provider.

## Monthly plans need expiring credits and a price-level decision

### Higgsfield sells a big number, a short life and a cost shown at the button

| Higgsfield plan | Price a month | Credits a month |
|---|---|---|
| Starter | $19 | 270 |
| Plus | $59 | 1,200 |
| Ultra | $129 ($99 first month) | 3,000 |
| Ultra | $250 | 6,000 |
| Ultra | $375 | 9,000 |

Higgsfield's rules matter more than its numbers ([Higgsfield pricing](https://higgsfield.ai/pricing.md)). "Subscription credits do not roll over and expire at the end of each credit cycle." Credit packs need an active subscription and last 90 days ([Higgsfield: credit packs](https://higgsfield.ai/creator-hub/help-center/credits/how-credit-packs-work)). Auto-refill is off by default, sells at $1 = 18 credits, and is closed to entry plans ([Higgsfield: auto-refill](https://higgsfield.ai/creator-hub/help-center/credits/how-does-auto-refill-work)). By calculation a Starter credit costs $0.070, a Plus credit $0.049 and an auto-refill credit $0.056, so the ladder pushes Starter users to Plus. Upgrades apply at once and the customer pays the difference; downgrades apply at the next cycle ([Higgsfield: upgrade or downgrade](https://higgsfield.ai/creator-hub/help-center/plans-and-subscriptions/how-do-i-upgrade-or-downgrade-my-plan)). The pricing page gives no "N credits = N videos" table. It shows the exact cost at the moment of use, and "credits for a failed generation are returned automatically" ([Higgsfield: how credits work](https://higgsfield.ai/creator-hub/help-center/credits/how-credits-work.md)).

The owner's $20 and $50 fit the market. Entry plans of eleven AI builders cluster at $14–$30 a month: Lovable sells 100 credits for $25 ([Lovable subscription plans](https://docs.lovable.dev/introduction/subscription-plans)), Emergent 100 credits for $20 ([Emergent pricing](https://emergent.sh/pricing)), and 10Web 100 credits for $14 on annual billing ([10Web pricing](https://10web.io/pricing/)). No vendor quotes a firm price for a whole site. Hostinger alone gives a range, 250–500 credits for a simple business page ([Hostinger Horizons](https://www.hostinger.com/horizons)), and Lovable gives four sample prompts from 0.50 to 1.70 credits ([Lovable pricing](https://lovable.dev/pricing)). **Manasites knows the site before the build, so it can publish a table that no competitor shows.**

On the life of plan credits the market is split. Higgsfield, Emergent, Base44 and 10Web expire them each cycle; Lovable, Bolt and Replit Pro roll them over for two months, and v0 for 65 days ([Lovable pricing](https://lovable.dev/pricing); [Bolt tokens](https://support.bolt.new/account-and-subscription/tokens); [Replit AI billing](https://docs.replit.com/billing/ai-billing); [v0 docs: pricing](https://v0.app/docs/pricing)). Top-ups almost always live longer than plan credits and cost more per credit; 10Web's top-up credit costs $0.40 against about $0.14 in its entry plan ([10Web pricing](https://10web.io/pricing/)).

### A suggested ladder of four plans at 100 credits per dollar

| Plan | Price a month | Credits a month | List value | Builds at once |
|---|---|---|---|---|
| Starter | $20 | 2,000 | $20 | 1 |
| Plus | $50 | 5,500 | $55 | 1 |
| Pro | $100 | 12,000 | $120 | 2 |
| Agency | $250 | 30,000 | $300 | 3 |

This ladder is a proposal; no plan price or allowance has been decided, and no test data was found on which spacing sells best. Its logic is the market's: an entry near $20, steps of ×2 to ×3, and more credits per dollar on the larger plans, as at Higgsfield and Durable ([Durable pricing](https://durable.com/pricing)). The prices mirror the top-up presets that are already built. The "builds at once" column reuses a rule that exists: parallel builds already depend on the plan (`docs/PROJECT-LOG.md:106`). The plan names are placeholders, because the desktop plans already use Solo, Studio and Agency.

The display unit is a real choice. The ledger stores micro-dollars, so 100 credits per dollar is a display change with no ledger change. It gives the Higgsfield look ("$20 a month = 2,000 credits") and whole numbers for small jobs: a chat edit is "about 80 credits", not "0.8 credits". The newer builders use big numbers (Framer 1,000, Durable 1,000), and Hostinger had to rescale its credits 50:1 after launch (search summary only, [Hostinger support](https://www.hostinger.com/support/hostinger-credits-how-the-shared-balance-works/)). The top-ups built on 2026-12-05 show $1 = 1 credit, and they are not deployed, so the change is cheapest now. Show the dollar value beside every credit number; EU consumer authorities ask for the real-money price next to credit amounts ([European Commission: CPC key principles](https://commission.europa.eu/document/8af13e88-6540-436c-b137-9853e7fe866a_en)).

The rules that go with the ladder follow the common market design. Plan credits are spent first and live for two billing cycles. Top-up credits never expire, as the owner decided, and are spent last. An upgrade applies at once and grants the difference in credits, which is Lovable's rule ([Lovable: manage subscription](https://docs.lovable.dev/introduction/manage-subscription)). A downgrade or a cancel applies at the end of the paid period, and top-up credits stay usable after a cancel. At full use, Starter leaves about $12.31 of $20 (62%) after $6.67 of AI and $1.02 of Stripe fees, and Pro leaves about $56.10 of $100 (56%); these are calculations from the ×3 markup and Stripe's 2.9% + $0.30 card fee plus 0.7% for Stripe Billing ([Stripe pricing](https://stripe.com/pricing)). Server cost, support, refunds and tax come out of the rest. The larger plans give an effective markup of ×2.5 to ×2.7 at full use.

### What typical jobs use: 633 credits for a small shop, 2,340 for a rich one

| Job | Basis | AI cost | Credits at ×3 |
|---|---|---|---|
| Small shop, 7 pages, 10 products | Measured | $2.11 | 633 |
| Rich shop, 10 pages, 104 sections | Measured | $7.80 | 2,340 |
| Small site, up to 5 kinds of page | Estimate | $2.33–$5.78 | 700–1,730 |
| Medium site, 6–12 kinds of page | Estimate | $4.49–$11.13 | 1,350–3,340 |
| Long site, 13–20 kinds of page | Estimate | $7.51–$17.24 | 2,250–5,170 |
| One fix round | Measured | $0.40–$0.66 | 120–200 |
| Chat edit, accepted | Estimate | $0.22–$0.31 | 65–95 |
| Chat plan, rejected | Estimate | $0.10 | 30 |
| Check, undo, preview, theme download | Measured | $0 | 0 |

The two measured rows are test builds T6 and T7 (`_deliverables/2026-12-01_fix-round-data/Manasites-Cost-Cut-Results-2026-12-01.md:41-65`). The three tier rows are the median and the high case of the tier model in the pricing evidence (`_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:159-163`). The fix-round row is the median and the maximum of a Sonnet round, and the same list gives $0 for a check (same file, `:77-89`); "Run check" also holds no credits (`docs/UI_CONTEXT.md:518-519`).

Read this table with three cautions. First, **the cost driver is sections per page, not page count**. One page step cost $0.137 on the small shop and $0.504 on the rich shop, almost four times more for the same unit (calculated from `_deliverables/2026-12-01_fix-round-data/data-after-deepseek/stages.csv`). The evidence report's rule for the build stage is $0.60 + $0.048 per section, which is about **180 credits plus 14 per section**, before fix rounds (`Manasites-Web-Pricing-Evidence-2026-12-02.md:99-110`). A public table should use "light" and "rich" pages, or sections, as a second axis. Second, the evidence is thin: nine test builds on three sites, both measured sites are shops, and no small site, no long site at today's recipe, no brochure site and no catalog above 10 products was ever built (`Manasites-Web-Pricing-Evidence-2026-12-02.md:58-59`, `:204`). The user's "long site" and "small site" rows are model estimates. Third, no chat edit has been measured.

On this table, Starter (2,000 credits) covers three small shops like T6, or one medium site at the median plus about seven chat edits, or 21–30 chat edits. It does not cover one rich 10-page shop. Plus (5,500) covers two rich shops and about ten edits. Pro covers five rich shops and Agency twelve. So Starter must be sold as "small sites and edits", and a customer with a rich site takes Plus for the build month or adds a top-up. The plan page should also say what never uses credits: checks, undo, the preview and the theme download. Hostinger charges for every message, "even questions" ([Hostinger support](https://www.hostinger.com/support/11136677-hostinger-ai-builder-agentic-mode-ai-credits/)), and Manasites can say the opposite.

### Credits at ×3 sell a site far below the $99 per-site list

| Markup | AI that $20 buys | Small shop | Rich shop | Chat edit |
|---|---|---|---|---|
| ×3 | $6.67 | $6.33 | $23.40 | $0.65–$0.93 |
| ×5 | $4.00 | $10.55 | $39.00 | $1.10–$1.55 |
| ×8 | $2.50 | $16.88 | $62.40 | $1.76–$2.48 |

The plan request and the recorded pricing direction pull in different directions, and the owner and Patrick must settle it before a pricing page goes public. Patrick's direction of 2026-12-02 is higher prices and a membership with an AI allowance (`TODO.md:132`). The pricing evidence recommends $99, $199 and $349 per site (`TODO.md:133`), and the 2026-12-05 update for Patrick keeps those prices as "the floor" (`_deliverables/2026-12-05_local-vs-app/source/report.html`, section "What a site earns"). A guide on record says to price at about 6–8 times the AI cost (`TODO.md:374`). Credits at ×3 charge $23.40 for the rich shop that the per-site list prices at $199.

One global markup cannot serve both jobs. A build can carry a high price: the same 10-page site cost $60.68 of AI at today's rates when a developer steered one long session by hand (`_deliverables/2026-12-05_local-vs-app/source/data.json`). A chat edit cannot. Lovable's sample prompts cost $0.13–$0.43 at its $0.25 credit (calculated from [Lovable pricing](https://lovable.dev/pricing)), and Replit says a simple request can cost as little as $0.06 ([Replit blog](https://replit.com/blog/effort-based-pricing-recap)). A Manasites edit at ×3 is already about two to five times Lovable's price, and at ×8 it reaches the level of a v0 user's complaint that "a simple change to an `<h1>` has sometimes cost me close to **$1.50**" ([Vercel Community](https://community.vercel.com/t/new-design-mode-why-do-simple-edits-now-require-ai-credits/44083)). If the partners want higher prices, the clean lever is a separate, higher rate for build runs and ×3 for chat runs. That needs the rate to travel with each hold; today the Cloud reads one markup at settle time (`cloud/src/credits.ts:121-130`).

### A flat subscription, a grant on each paid invoice, and lots that expire

Use a normal Stripe subscription with one flat recurring price per plan, and grant credits in the Manasites ledger when `invoice.paid` arrives and the subscription is `active`; Stripe says "You can provision access to your product when you receive this event" ([Stripe: subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks)). Much of this exists. The Cloud already handles `invoice.paid` and writes a renewal row with the unique reference `stripe-invoice:<id>`, but it grants no credits (`cloud/src/billing/stripe.ts:336-350`). The catalog has a `subscription` kind with a plan and seats and no credits field, and it refuses web plans with the message "sell web access as a credit pack" (`cloud/src/billing/catalog.ts:50-61`). Do not use Stripe's own billing credits: they "reconcile at invoice time, but customers can exceed their balance during the cycle", and Stripe now says to "use Metronome for any new integration" ([Stripe: credit-based pricing](https://docs.stripe.com/billing/subscriptions/usage-based/use-cases/credits-based-pricing-model)).

The main new work is in the ledger. It has kinds and unique references but no lots and no expiry (`cloud/src/db.ts:247-287`). Plan credits need a grant with its own expiry date, a spend order (plan credits first, then the soonest to expire, which is Higgsfield's order), and an expiry entry when a grant lapses. Top-up terms in code say credits "don't expire" (`cloud/src/billing/topups.ts:31`), so plan credits need their own terms and their own ledger kind. Plan credits that cost less than top-up credits also break the rule "one paid credit = $1 paid", so an accountant should confirm how to book them.

The remaining rules are standard Stripe settings. For an upgrade, set `proration_behavior` to `always_invoice` and "Combine this setting with pending updates so the subscription doesn't update unless payment succeeds" ([Stripe: change price](https://docs.stripe.com/billing/subscriptions/change-price)); grant the difference when that invoice is paid. A failed renewal makes the subscription `past_due`, and Smart Retries run "up to 8 retries within 2 weeks" ([Stripe: Smart Retries](https://docs.stripe.com/billing/revenue-recovery/smart-retries)); grant nothing, show a banner, and keep top-up credits usable. Credits arrive about an hour after the renewal time, because Stripe waits an hour before it attempts payment ([Stripe: subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks)). The Stripe customer portal covers cancel, plan switch, card update and invoices, but "You can't display the customer portal inside an iframe" ([Stripe: customer portal](https://docs.stripe.com/customer-management)), so it opens in a new tab; the "Manage billing" link is not built yet (`TODO.md:266`). Annual plans should wait: Stripe sends no monthly event for a yearly price, so monthly grants on an annual plan need an own scheduler.

A subscription also adds auto-renewal law that one-time top-ups do not have. A lawyer must confirm each point. In the US no federal click-to-cancel rule is in force after a court vacated it on 2025-07-08 ([Consumer Finance Monitor](https://www.consumerfinancemonitor.com/2025/07/23/eighth-circuit-voids-ftc-click-to-cancel-rule/)), but ROSCA still requires clear terms, express consent and "simple mechanisms" to stop charges, and about 30 states have their own laws ([Jones Day](https://www.jonesday.com/en/insights/2026/05/ftc-revives-clicktocancel-rule-new-risks-for-subscription-businesses)). California requires that customers can cancel "as easily as they signed up" ([Davis Wright Tremaine](https://dwt.com/insights/2024/10/ab-2863-updates-california-automatic-renewal-law)). The EU has required an online "withdraw from contract" function, usable without login, since 2026-06-19 ([K&L Gates](https://www.klgates.com/thought-leadership/New-EU-Withdrawal-Button-Requirement-Practical-Implications-and-Recommendations-for-US-and-Global-Online-Sellers-7-8-2026)). The UK subscription regime starts in January 2027 and adds key information before sign-up, renewal reminders, cooling-off periods and online cancel ([TLT](https://www.tlt.com/insights-and-events/insight/dmcc-act-subscription-contracts-regime-brought-forward-by-the-pm-what-do-businesses-need-to-know)). One checkout block can serve all regions: the price and period, "renews automatically until you cancel", the credits per period and their expiry, the next charge date, how to cancel, and one unticked consent box. German case law is hostile to clauses that cut off prepaid balances ([MTR Legal](https://www.mtrlegal.com/en/bgh-rules-netflix-cancellation-with-voucher-credit-as-invalid/)); a monthly allowance inside a subscription is a different thing, but the lawyer must confirm that its expiry is safe for EU consumers.

## Four phases and 47–63 developer days, most of them on reused plumbing

| Phase | Scope | Days |
|---|---|---|
| 0 | Decisions, live tests, Shopify and Stripe setup | 1–2 |
| 1 | Preview pictures in a two-column workspace | 4–6 |
| 2 | Chat: plan, approve, apply, undo, credits per run | 21–26 |
| 3 | Monthly plans: expiring credits, subscription, portal | 13–17 |
| 4 | Live preview stream, click-to-select, desktop view | 8–12 |

The days are this report's own estimate for one developer who works with Claude, tests included; the research notes hold no effort data. They do not count the owner's waiting time, Stripe or Shopify answers, or a lawyer. The order follows dependency and risk. The preview comes first because the chat needs a way to show its result. The chat comes before the plans because top-ups alone can pay for chat edits, and because the plans are easier to sell once edits give a reason to stay. Phase 3 does not depend on phase 2, so it can move forward if the owner wants to publish prices earlier.

| Need | Reuse | New |
|---|---|---|
| Preview pictures | QA password steps, screenshot routes | Preview target, refresh signal |
| Live stream | `server/browser.ts`, `BrowserPane.tsx` | Per-build context, allow-list, limits |
| Run a chat step | `spawnFixStep`, step caps, event logs | Run mode `chat`, prompt builder |
| Read-only plan | `READ_ONLY` tool set | Main-agent switch, path allow-list |
| Reference images | Engine `Read` image blocks | Upload route, resize |
| Push | `uploadToDraft`, role check | 429 retry, validation gate |
| Undo | Snapshot pattern | Per-change snapshot, restore route |
| Charge | `placeHold`, settle, usage tags | Chat hold key, own ledger file |
| Storage | Numbered migrations, account scope | Migration 009, six tables |
| Locking | 409 busy checks, `serialized()` | Chat-busy flag, database lock |
| Plans | Stripe client, webhook inbox, fake Stripe tests | Credit lots, plan catalog kind, portal |

**Phase 0: owner work before code (1–2 days).**

1. Make the decisions in the next section; price level, display unit and ladder come first.
2. Approve and run the five live tests on a Manasites build store, never on a client store.
3. Ask Shopify Partner Support in writing about a storefront proxy, and request the theme-files exemption for `themeFilesUpsert`.
4. Finish the top-up go-live tasks (Stripe test key, webhook, tax route, lawyer check) and say "deploy" for the Cloud (`TODO.md:135`). Chat edits need customers who can hold credits.
5. Correct the two docs that still say ×2.

**Phase 1: preview pictures (4–6 days).**

1. Build one "preview target" module that knows the store host, theme id, password and current path.
2. Take a desktop and a phone screenshot on the server after each `uploadToDraft`, with a short wait and one retry.
3. Add the two-column workspace: preview column with page picker, width switch and Refresh; `preview` as a tab on narrow screens.
4. Change "Preview the draft theme" to a named pop-up window that the app loads again after each change.
5. For theme-zip builds, show the preview while the build store still holds the build, and a clear notice after.
6. Run `npx tsc --noEmit` and `npx vitest run`, and look at the page at all widths.

**Phase 2: chat (21–26 days).**

1. Engine: read-only switch for the main agent, path allow-list for `Write` and `Edit`, chat instructions (2–3 days).
2. Migration 009 and the chat routes: sessions, messages, image upload with resize (3–4 days).
3. Propose run: run mode, prompt builder, proposal schema, hashes computed by the server (3 days).
4. Confirm and apply: atomic confirm, snapshot, apply run, changed-file check, validation, push with 429 retry, restore on failure, Undo and Restore (4–5 days).
5. Credits: one hold per run, own ledger file, settle at once, usage tags, cost line under each reply (2 days).
6. Locks: 409 answers in both directions, chat-busy flag, recovery after a server restart (1 day).
7. UI: chat column, question cards, plan card, attachments, result with change list and Undo, session list (4–5 days).
8. Tests, then about 20 scripted edits on a development store to measure real cost and success rate; update the credits table (2–3 days). The paid test needs the owner's go-ahead.

**Phase 3: monthly plans (13–17 days).**

1. Cloud ledger: credit lots with expiry, a plan-credit kind, the spend order and an expiry entry (3–4 days).
2. A catalog kind for a plan with credits, Checkout in subscription mode, and the grant on `invoice.paid` (2 days).
3. Upgrade, downgrade, cancel and failed-renewal rules (2–3 days).
4. The "Manage billing" link to the Stripe customer portal (1 day).
5. Web app: plan page with the credits table, credits pill with plan credits, top-up credits and the next expiry date (2–3 days).
6. Checkout terms, consent box, confirmation and reminder emails, the EU withdraw function, and a terms draft for the lawyer (2 days).
7. Tests with the fake Stripe, then one test-mode subscription from sign-up to cancel (1.5–2 days).

**Phase 4: live preview and click-to-select (8–12 days).**

1. Measure memory and CPU of one headless Chrome page on the server (0.5 day).
2. Make `server/browser.ts` safe for production: one context per build, store-host allow-list, idle timeout, session cap, no internal addresses (3–4 days).
3. Map a click to its section and put the section into the chat prompt as a chip (2–3 days).
4. Desktop app: a `WebContentsView` beside the chat, with its own session partition and a navigation allow-list (3–4 days).

Later, and only if needed: annual plans, auto-recharge, free manual edits of text and color without AI, a git repository per build for diffs and history, the move from REST assets to `themeFilesUpsert`, and a reverse proxy after Shopify's written answer.

## Sixteen decisions for the owner, each with a default, and ten risks

- **1. Price level (owner and Patrick).** Options: one rate of ×3 for all runs; a higher global markup; a separate, higher rate for build runs with ×3 for chat. **Suggested default: keep ×3 for everything at launch,** because it is decided and built and it keeps chat edits near market prices. If Patrick wants higher prices, raise the build rate only, not the global markup.
- **2. Credit display unit.** Options: $1 = 1 credit (today's top-up screen) or $1 = 100 credits. **Suggested default: 100 credits per dollar,** with the dollar value shown beside it. It is a display change only, and it is cheapest before top-ups go live.
- **3. Plan ladder.** **Suggested default:** Starter $20 = 2,000 credits, Plus $50 = 5,500, Pro $100 = 12,000, Agency $250 = 30,000, with 1, 1, 2 and 3 builds at once. For a higher price level, keep every plan at 100 credits per dollar instead.
- **4. Life of plan credits.** Options: expire each cycle (Higgsfield) or live two cycles (Lovable, Bolt, Replit). **Suggested default: two cycles,** because builds come in bursts and a lost month of credits causes complaints. Top-up credits never expire and are spent last.
- **5. Who can buy top-ups.** Options: every signed-in account (as built) or plan members only (Higgsfield, Lovable, Bolt, v0). **Suggested default: plan members only,** because the owner wants plans to replace one-time fees. Accounts without a plan can still spend credits they hold.
- **6. First-month boost and annual billing.** Framer gives 2× credits in month one. **Suggested default: no boost and no annual plan at launch.** A boost plus a cancel after month one drops Starter's margin to about 28% (calculated), and annual plans need an own grant scheduler.
- **7. Upgrade, downgrade and cancel.** **Suggested default:** an upgrade applies at once and grants the difference in credits; a downgrade or cancel applies at the end of the paid period; cancel is online, through the Stripe portal.
- **8. Web preview route.** **Suggested default:** screenshots after each change plus a named pop-up in phase 1; the live stream in phase 4; no proxy until Shopify answers in writing.
- **9. Theme-zip builds.** The build store is reset when another build needs it. **Suggested default:** preview and chat work while the store still holds the build, with a clear notice; the customer connects an own store to keep editing. Decide later whether Manasites installs the theme again on demand.
- **10. Confirm model.** **Suggested default:** plan-first is the only mode; one plan card per request; a second confirm only for deletes, global settings and large file counts; no auto-apply switch in the first version.
- **11. Charges for rejected plans, failed runs and undo.** **Suggested default:** charge a rejected plan (about 30 credits); charge nothing when a run fails before any AI call or fails on Manasites' side; Undo is free and the undone edit stays charged. Add a "this result was wrong" refund button later.
- **12. Chat holds and limits.** **Suggested default:** holds come from the account's free credits, outside "Budget per build"; 75 credits for a plan and 300 for an apply; the minimum to send a message is the plan hold; one running chat per build; 40 messages per session; a daily chat spend cap per account.
- **13. Storage and retention.** **Suggested default:** Postgres migration 009 for sessions, messages, runs and proposals; images and snapshots as files in the build folder; delete both with the build; delete attachments of idle sessions after 90 days; keep the last 50 snapshots per build. The retention numbers are engineering choices.
- **14. Models.** **Suggested default:** Sonnet for the plan and the apply; test Haiku for the plan; Opus only as a retry.
- **15. What the chat may change.** **Suggested default:** theme files only; no products, pages, menus or settings outside the theme; no publish; the server never pushes to a live theme.
- **16. Legal review before plans go live.** **Suggested default:** one checkout block for all regions, the consumer flow for every buyer, and a lawyer's check of plan-credit expiry, the US state rules, the EU withdraw function and the UK rules for January 2027.

The risks below are ordered by how much they can hurt.

1. **Customer text drives an agent on the app server.** Builds run as processes with no sandbox per build (`docs/HOSTED.md:271-284`), and chat is the first place where a customer's free text and images are the task. Removing `Bash`, the network tools and the Shopify token from chat runs is the mitigation; the path allow-list must be real code.
2. **The engine cannot enforce the rule today.** It ignores the permission flags and has no read-only main mode. A prompt-only "do not edit" rule would repeat the Replit failure.
3. **The web preview is a picture.** Users who expect a live page inside the workspace get screenshots until phase 4. Say this in the UI.
4. **Shopify platform changes.** The REST Asset path is legacy, the GraphQL path needs an exemption, and Canvas is now a direct competitor for chat edits on Shopify's own themes.
5. **No measured chat cost.** The 65–95 credit figure can be wrong by a factor of two. Each run also starts cold and pays its cache write again, so a one-word change has a cost floor.
6. **Thin build data.** The credits table rests on three sites. Do not publish it as a promise; publish ranges and show the quote before each build.
7. **Billing collisions.** A chat hold can overwrite a build hold, and a shared ledger file can charge twice, unless chat gets its own key and file. Holds and locks also live in one process (`server/hosted/holds.ts:28-37`), so a second app server would break them.
8. **The default build budget is too small.** At ×3 the $10 "Budget per build" buys $3.33 of AI, and the measured rich shop needs $7.80. Plans will make this visible; the quote before the build should replace the fixed budget.
9. **Someone else edits the theme.** A customer can publish the build theme or change it in Shopify's editor. The role check and a checksum comparison before each push are the guards; `config/settings_data.json` needs extra care because Shopify rewrites it.
10. **Margin.** Bonus credits on larger plans, any first-month boost and a "subscribe, build, cancel" customer all lower the effective markup below ×3.

## Conclusion

The three requests are one product decision. A monthly plan is hard to justify for a customer who converts one site and stops, and the pricing evidence named that risk when it advised against web subscriptions (`_deliverables/2026-12-02_pricing/Manasites-Web-Pricing-Evidence-2026-12-02.md:425-440`, `:621-625`). The chat changes the answer, because it gives the customer a reason to come back each month, and the preview is what makes the chat usable. That link is an inference, not a measured result, so the first number to watch after launch is how many customers send a chat message in their second month.

Two findings change how to build. Safety comes from what the AI run cannot do, not from what it is told: a plan run without write tools and an apply run limited to approved files make the owner's rule true even when the model is wrong or misled. And one markup cannot price both jobs, because a build competes with a developer's time while a chat edit competes with edits that cost cents elsewhere. Manasites has three things that Shopify's own chat does not offer today: approval before any change, a cost shown before the click, and a theme that stays portable. The open unknowns are small and cheap to close: five live tests on a build store, about twenty measured chat edits, and one written answer from Shopify.

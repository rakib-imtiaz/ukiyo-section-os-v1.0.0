# Chat edit backend for Manasites: propose, confirm, then apply (state: December 2026)

All web sources were read on 2026-12-05. Repo sources are relative links from this file to `C:\patrick_workspace\SHOPIFY_APP\themebot-desktop` and were read on the same day, read-only. No Shopify store, Stripe account or Anthropic API was called. No `.env` or `secrets.env` file was opened. All dollar figures in "Inferences" are my own calculations from the cited prices, not measured costs.

## 1. Agent loop: Messages API with tools, Claude Agent SDK, or the repo's own engine? How does plan mode work, and what fits a multi-user server?

### Takeaway
Reuse the repo's own engine (a manual Messages API loop). It already has the budget, ledger, tool and confinement parts that a paid multi-user chat needs. The Agent SDK's plan mode is a useful pattern to copy, but its own docs show that plan mode alone does not block every change.

### Cited Findings

**The three options, as Anthropic describes them**
- Anthropic lists four surfaces. With the Client SDK, "You write the tool loop yourself, or let the client SDK's beta tool runner drive it." The Agent SDK is "A library that runs the Claude Code binary". Managed Agents is "A hosted agent harness that runs the agent loop" in an Anthropic cloud sandbox or a self-hosted sandbox. — [Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview)
- "The Agent SDK spawns and supervises a `claude` CLI subprocess that owns a shell, a working directory, and session files on disk. Hosting it is not like hosting a stateless API wrapper." "One agent session maps to one subprocess." — [Agent SDK hosting](https://code.claude.com/docs/en/agent-sdk/hosting)
- Sizing guide for the Agent SDK: "1 GiB RAM, 5 GiB disk, and 1 CPU per agent is a reasonable starting point". Token cost "typically dominates" container cost (about $0.05 per hour for a container). — [Agent SDK hosting](https://code.claude.com/docs/en/agent-sdk/hosting)
- Multi-tenant use of the Agent SDK needs isolation work: `settingSources: []`, one `CLAUDE_CONFIG_DIR` per tenant, `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`, one `cwd` per tenant. There is no top-level session timeout; use `maxTurns`. — [Agent SDK hosting](https://code.claude.com/docs/en/agent-sdk/hosting)
- "Unless previously approved, Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products, including agents built on the Claude Agent SDK." Products must use API key authentication. — [Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview)
- Branding rule for SDK products: "Claude Code" and "Claude Code Agent" are not permitted names. "Your product should maintain its own branding and not appear to be Claude Code or any Anthropic product." — [Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview)
- Managed Agents bills tokens plus "$0.08 USD per session-hour" while a session runs. Idle time is not billed. — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- Managed Agents is in beta (header `managed-agents-2026-04-01`) and is not eligible for zero data retention: "Sessions are stateful resources; transcripts persist until you delete them." — [Managed Agents permission policies](https://platform.claude.com/docs/en/managed-agents/permission-policies)

**How plan mode and approval work in Claude Code and the Agent SDK**
- Claude Code plan mode "reads files, runs shell commands to explore, and writes a plan, but does not edit your source". The user enters it with Shift+Tab, `/plan` or `claude --permission-mode plan`. — [Claude Code permission modes](https://code.claude.com/docs/en/permission-modes)
- When the plan is ready, Claude Code offers fixed choices: "Yes, and use auto mode" (or "Yes, auto-accept edits"), "Yes, manually approve edits", "No, keep planning". Plan files are saved in `~/.claude/plans/`. — [Claude Code permission modes](https://code.claude.com/docs/en/permission-modes)
- Agent SDK permission modes are `default`, `dontAsk`, `acceptEdits`, `bypassPermissions`, `plan` and `auto`. The check order is: hooks, deny rules, ask rules, permission mode, allow rules, then the `canUseTool` callback. — [Agent SDK permissions](https://code.claude.com/docs/en/agent-sdk/permissions)
- In SDK `plan` mode: "Claude explores and plans. Edits made with Claude's file tools go to your `canUseTool` callback even when an allow rule matches them". Shell commands in plan mode go to the auto-mode classifier when it is available (`useAutoModeDuringPlan`, on by default), not to the callback. — [Agent SDK permissions](https://code.claude.com/docs/en/agent-sdk/permissions)
- The documented "locked-down agent" is `allowedTools: ["Read","Glob","Grep"]` with `permissionMode: "dontAsk"`. `disallowedTools: ["Bash"]` removes the tool definition from the request. Deny rules hold even in `bypassPermissions`. "Auto-approved tools never reach `canUseTool`." Sub-agents inherit plan mode. `setPermissionMode()` changes the mode in the middle of a session. — [Agent SDK permissions](https://code.claude.com/docs/en/agent-sdk/permissions)
- `canUseTool(toolName, input, {signal, suggestions})` returns `{ behavior: "allow", updatedInput }` or `{ behavior: "deny", message }`. "The callback can stay pending indefinitely". For long waits the docs say to "register a `PreToolUse` hook that returns the `defer` decision instead of waiting in the callback, so the process can exit and resume later from the persisted session". — [Agent SDK user input](https://code.claude.com/docs/en/agent-sdk/user-input)
- Managed Agents has per-tool policies: `always_allow` ("The tool executes automatically with no confirmation") and `always_ask` ("The session pauses and waits for your approval before executing"). The agent toolset defaults to `always_allow`. "Custom tools run in your application, under your control, so permission policies don't apply to custom tools." — [Managed Agents permission policies](https://platform.claude.com/docs/en/managed-agents/permission-policies)

**What the repo's engine already does**
- The engine is "A manual streaming loop over the Messages API (beta namespace)". The file comment says: "Owning the loop is what lets the engine check the budget before every request, size max_tokens to what is left, stop on the runner's kill, and run sub-agents in-process." History is append-only, which keeps the prompt cache warm. Session options include `tier`, `meter`, `permissions`, `maxTurns`, `maxSessionUsd`, `maxContext`, `signal`. End states are `done`, `budget`, `refusal`, `max_turns`, `error`, `aborted`, `context`, `step_limit`. — [engine/src/agent.ts](../../../engine/src/agent.ts)
- Tools are `Read, Write, Edit, Glob, Grep, Bash, WebFetch, TodoWrite, Agent`. A read-only set exists: `READ_ONLY = new Set(['Read','Glob','Grep','WebFetch','TodoWrite'])`. `toolsFor(allowed, kind, …)` with kind `explore` gives only read-only tools. Tool inputs are checked with zod before a tool runs. — [engine/src/tools/index.ts](../../../engine/src/tools/index.ts)
- File tools confine every path to the workspace (also through symlinks). `Write` and `Edit` refuse a file that changed since the model read it (`readState` holds the file's mtime). — [engine/src/tools/fs.ts](../../../engine/src/tools/fs.ts)
- Permissions come from `<workspace>/.claude/settings.json` (`permissions.allow` / `deny`; deny wins). Defaults deny `git push` and `rm -rf`. `checkCommand()` keeps `cd` and redirects inside the workspace and refuses commands the parser does not fully understand. `ANTHROPIC_*` and `MANASITES_*` environment names are blocked. — [engine/src/permissions.ts](../../../engine/src/permissions.ts)
- `CostMeter` reserves the worst-case cost before each request ("A request that does not fit is never sent") and writes one JSONL ledger line per request with model, cost and token counts. — [engine/src/cost.ts](../../../engine/src/cost.ts)
- The server starts the engine as a child process with an allow-listed environment and scrubs secrets (`shpat_`, `shpss_`, `sk-ant-` patterns) from output. `spawnFixStep` passes `--max-turns`, `--max-session-usd`, `--max-context` and `--model`. — [server/factory/runner.ts](../../../server/factory/runner.ts)
- Short capped sessions are already the house pattern: `STEP_CAP_USD = { haiku: 0.5, sonnet: 1.0, opus: 1.5 }`, `STEP_MAX_CONTEXT = 100_000`. The file records that one long Opus fix session cost $10.05 (157 calls, about 75k tokens re-read per call). — [server/factory/fix-steps.ts](../../../server/factory/fix-steps.ts)

### Inferences
- The engine is the best fit. It is already a Messages API tool loop with a per-request budget check, a cost ledger, model tiers, a read-only tool set, workspace confinement and a spawn path with turn, cost and context caps. A chat message can be one more short capped session, like a fix step.
- The Agent SDK would add a second agent runtime next to the engine. It needs about 1 GiB RAM per live session and per-tenant config isolation. Its plan mode still lets shell commands run through a classifier, so "plan mode" alone is not a hard "no changes" promise. A hard promise needs the locked-down setup (`allowedTools` read-only plus `dontAsk`), which is the same idea the engine can do with its `READ_ONLY` set.
- Managed Agents is a poor fit today. The theme files live on the Manasites server, so the file tools would have to be custom tools anyway, and the docs say permission policies do not apply to custom tools. It also adds session-hour billing and stored transcripts on Anthropic's side.
- The useful part of Claude Code plan mode to copy is the shape: a read-only run that ends with a saved plan, then fixed answer buttons (approve, keep planning), then a second run with edit rights. Copy the `defer` idea too: do not keep a process waiting for the user's answer. End the propose run, store the proposal, and start a new run when the user confirms.
- For chat, give the model no `Bash`, no `Agent` and no `WebFetch`. A header edit needs only `Read`, `Glob`, `Grep` in the propose run and `Read`, `Write`, `Edit` in the apply run. This removes the largest risk surface (shell, network, sub-agents).

### Gaps
- I did not check whether the engine CLI has a flag that limits the main session to read-only tools or to a path allow-list. `toolsFor(…, 'explore')` exists for sub-agents; a main-session switch may need new code.
- I did not check whether the engine can save and resume a conversation across processes. The chat needs this if a session keeps model history between messages.
- Memory use of one engine child process was not measured.
- The claude-api skill reference bundled with Claude Code (cached 2026-11-03) says forced `tool_choice` (`any` or `tool`) returns a 400 error on Fable 5.2, Opus 5.5 and Sonnet 5.5. I did not confirm this on a live docs page. The pricing page does show an empty "any, tool" cell for Opus 5.5 and Sonnet 5.5, which agrees with it.
- Anthropic API rate limits per usage tier were not read. They decide how many chat runs can go at the same time.

## 2. Vision: how to send reference images and a screenshot of the current preview

### Takeaway
Send images as base64 blocks before the text, after the server resizes them. Image cost is easy to compute before the call: `ceil(width/28) × ceil(height/28)` tokens. A 1440×900 preview screenshot costs 1,716 tokens.

### Cited Findings
- Supported formats are JPEG, PNG, GIF and WebP (only the first frame of an animation). Sources can be base64, a `url`, or a Files API `file_id`. Put images before the text. — [Vision](https://platform.claude.com/docs/en/build-with-claude/vision)
- Limits as read on the page: 600 images per request, 8000×8000 px per image, 10 MB per image in base64 form on the Claude API, 128 MB per request. With more than 20 images in a request, each image must be at most 3,000 px per side. Images in earlier turns and in `tool_result` blocks count. — [Vision](https://platform.claude.com/docs/en/build-with-claude/vision)
- Cost: an image uses `⌈width/28⌉ × ⌈height/28⌉` visual tokens. The high-resolution tier (Claude 4.7 and later) allows a 2,576 px long edge and up to 4,784 tokens. The standard tier allows 1,568 px and 1,568 tokens. — [Vision](https://platform.claude.com/docs/en/build-with-claude/vision)
- Examples from the page: 1000×1000 = 1,296 tokens. 1920×1080 = 2,691 tokens (high-resolution) or 1,560 (standard). 2000×1500 = 3,888 or 1,564. 3840×2160 = 4,784 or 1,560. — [Vision](https://platform.claude.com/docs/en/build-with-claude/vision)
- "At Claude Opus 5.5's $4 USD per million" input tokens, 1,000 images of 1000×1000 cost about $5.18 and 1,000 4K images about $19.14. High resolution uses "up to roughly three times more visual tokens"; the page says to "downsample images before sending to control token costs". — [Vision](https://platform.claude.com/docs/en/build-with-claude/vision)
- Base64 images are sent again on every turn. The Files API keeps request bodies small. Heavy JPEG compression can make text hard to read. The model reads no image metadata. Images under 200 px may be misread. — [Vision](https://platform.claude.com/docs/en/build-with-claude/vision)
- Files API: 500 MB per file, 1 TB per organization, files stay until deleted or until `expires_at` (`expires_in_seconds` from 3,600 to 7,776,000). File operations are free; content is billed as input tokens. "Files are not scoped to an end user, conversation, or session… Never accept `file_id` values from end users". Not eligible for zero data retention. Uploaded files cannot be downloaded again. — [Files API](https://platform.claude.com/docs/en/build-with-claude/files)
- Token counting cannot count images with a `url` or `file` source: "Send images and PDFs as base64 to count them". — [Token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting)
- Prompt caching: "Adding or removing images anywhere in the prompt invalidates the message cache". User-turn images are cacheable. — [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- The engine already takes screenshots. `BrowserResize` uses 375, 768 and 1440 px widths (default heights 812, 1024, 900). `BrowserScreenshot` saves `.png` or `.jpg` into the project (`qa/screenshots/browser/`), for the viewport, one element (`selector`) or the full page. Full pages taller than 4,000 px are saved in parts, because "the API refuses images over 8000px". — [engine/src/tools/browser.ts](../../../engine/src/tools/browser.ts)
- The engine's `Read` tool returns PNG, JPG, GIF and WebP files "as the image itself". Tool results can carry image blocks. — [engine/src/tools/fs.ts](../../../engine/src/tools/fs.ts), [engine/src/tools/types.ts](../../../engine/src/tools/types.ts)
- The engine budgets `IMAGE_TOKENS = 5000` per image when it reserves cost. — [engine/src/agent.ts](../../../engine/src/agent.ts)

### Inferences
- Resize on the server before any AI call. The cost follows pixel area: tokens ≈ width × height ÷ 784. About 1.15 million pixels gives about 1,500 tokens (for example 1456×816 = 52×30 = 1,560 tokens, or 1260×945 = 45×34 = 1,530 tokens). A cap on the long edge alone is not enough on high-resolution models: 1568×1045 is 56×38 = 2,128 tokens.
- A desktop viewport screenshot at 1440×900 is 52×33 = 1,716 tokens. A mobile viewport at 375×812 is 14×29 = 406 tokens. Sending both costs 2,122 tokens, about $0.004 of fresh input on Sonnet 5.5.
- Prefer a screenshot of the one section (the header) with `selector`. It is smaller and keeps small text readable.
- Use base64, not the Files API. Base64 works with token counting, keeps customer images off Anthropic's file store, and avoids the `file_id` scoping risk. Prompt caching removes most of the resend cost.
- Keep images append-only in the model history. Do not strip old images to save tokens in the middle of a session, because that breaks the message cache. Expect one message-cache miss on the first request after a new image arrives; measure this.
- The 10 MB limit is on the base64 form, so the raw file must be under about 7.5 MB. After a server resize to about 1.2 megapixels, a JPEG or PNG is far below this.
- Treat uploaded images as untrusted input. An image can hold text that tells the model to do something else. This is one more reason to enforce the confirm rule in code (section 4).
- The server, not the model, should take the "current preview" screenshot before the propose call. That makes the image cost fixed and removes browser tools from the chat run.

### Gaps
- I did not confirm which tier (high-resolution or standard) Haiku 5.5 uses.
- Shopify storefronts can send `X-Frame-Options: DENY` or `frame-ancestors 'none'`; I found this only in community threads, and found no official page about framing a theme preview URL. The chat panel may not be able to show the preview in an iframe. — [Shopify community thread](https://community.shopify.com/t/unnecessarily-strict-and-uncustomizable-http-response-headers-x-frame-options-csp/90216)
- [docs/UI_CONTEXT.md](../../../docs/UI_CONTEXT.md) says store builds show a "Preview the draft theme" link, and theme-zip builds have "no preview link anywhere". How the chat shows a refreshed preview for theme-zip builds is an open product question (server screenshots are one answer).
- Whether the engine's `Read` tool downsizes images before it returns them was not checked.

## 3. Cost control per message: prices, caching, token counting, model choice, and the cost of a typical edit

### Takeaway
A typical header edit costs about $0.22 to $0.31 of AI on Haiku-or-Sonnet propose plus Sonnet apply, so about $0.65 to $0.93 in credits at ×3. Prompt caching cuts the apply step by about two thirds. Short capped runs matter more than model choice.

### Cited Findings

**Prices (USD per million tokens)**

| Model | Input | 5 min write | 1 h write | Cache read | Output |
|---|---|---|---|---|---|
| Fable 5.2 | $8 | $10 | $16 | $0.20 | $40 |
| Opus 5.5 | $4 | $5 | $8 | $0.20 | $20 |
| Sonnet 5.5 | $2 | $2.50 | $4 | $0.10 | $10 |
| Haiku 5.5, prompt ≤100k | $0.10 | $0.125 | $0.20 | $0.01 | $0.50 |
| Haiku 5.5, prompt >100k | $0.50 | $0.625 | $1 | $0.05 | $2.50 |

- All rows above. — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- Haiku 5.5 prompt length "counts all of its input tokens, including cache reads and cache writes", and the price tier is set per request. — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- Cache multipliers: 5-minute write 1.25×, 1-hour write 2×. Cache read 0.025× on Fable 5.2, 0.05× on Opus 5.5 and Sonnet 5.5, 0.1× on other models. A 5-minute write pays back "after one cache read"; a 1-hour write "after two cache reads". — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- Tool use adds a system prompt of 286 tokens on Opus 5.5, Sonnet 5.5 and Haiku 5.5. The Claude 4.7+ tokenizer "produces approximately 30% more tokens". Batch API gives 50% off. Fast mode costs more (Fable 5.2 $16/$80, Opus 5.5 $8/$40). There is no free tier. — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- Prompt caching: default TTL is 5 minutes; 1 hour with `"cache_control": {"type": "ephemeral", "ttl": "1h"}`. Each use refreshes the TTL at no cost. Minimum cacheable size is 512 tokens on Fable 5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5. Up to 4 breakpoints. A top-level `cache_control` turns on automatic caching. — [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- What breaks the cache: a change to tool definitions invalidates everything; adding or removing images invalidates the message cache; a change to thinking or effort settings invalidates message blocks. Caches are isolated per workspace. Usage fields are `cache_creation_input_tokens`, `cache_read_input_tokens`, `input_tokens`. — [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- Token counting: `POST /v1/messages/count_tokens` (`client.messages.countTokens`) returns `{ input_tokens }`. It accepts system, tools, images and PDFs. It is "free to use". Limits are 5,000, 10,000 or 20,000 requests per minute by tier, separate from message limits. "The token count is an estimate". It has no caching logic. — [Token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting)
- Structured output: `output_config.format` with `"type": "json_schema"` returns valid JSON, and `strict: true` on a tool validates tool inputs. Both work in one request and with streaming. Schemas need `additionalProperties: false`; recursive schemas are not supported; array `minItems` accepts only 0 or 1. Supported models include Fable 5.x, Opus 5.5, Sonnet 5.5 and Haiku 5.5. The first request with a new schema is slower; compiled grammars are cached for 24 hours from last use. — [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- The engine's price table matches the pricing page for its three tiers: Opus 5.5 `{input 4, output 20, cacheRead 0.2, cacheWrite5m 5, cacheWrite1h 8}`, Sonnet 5.5 `{2, 10, 0.1, 2.5, 4}`, Haiku 5.5 `{0.1, 0.5, 0.01, 0.125, 0.2}` with a `longPrompt` rate over 100,000 tokens. Tiers are `opus | sonnet | haiku` only. The engine asks only for the 5-minute TTL. Unknown model ids bill at the highest known rates. — [engine/src/models.ts](../../../engine/src/models.ts)
- The engine estimates input before each request with `CHARS_PER_TOKEN = 3` and `IMAGE_TOKENS = 5000`, and `CostMeter.reserve` holds the worst case first. — [engine/src/agent.ts](../../../engine/src/agent.ts), [engine/src/cost.ts](../../../engine/src/cost.ts)

### Inferences

**Estimate for "add a vertical side menu to the header section".** Assumptions, not measurements: system prompt plus tool definitions 4,000 tokens; user text plus one reference image plus one preview screenshot 3,400 tokens; header Liquid, CSS and JS read from disk 14,000 tokens; propose run of 3 requests with 3,500 output tokens (plan plus thinking); apply run of about 7 requests from a cold cache with 9,000 output tokens. This gives: propose = 24,000 cache-write, 30,000 cache-read, 3,500 output tokens; apply = 40,000 cache-write, 210,000 cache-read, 9,000 output tokens.

| Phase | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 | Fable 5.2 |
|---|---|---|---|---|
| Propose | $0.005 | $0.10 | $0.20 | $0.39 |
| Apply | $0.012 | $0.21 | $0.42 | $0.80 |

Worked example, Sonnet 5.5 apply: 210,000 × $0.10/M + 40,000 × $2.50/M + 9,000 × $10/M = $0.021 + $0.10 + $0.09 = $0.211.

| Propose + apply | AI cost | Credits ×3 | Credits ×2 |
|---|---|---|---|
| Haiku + Sonnet | $0.22 | $0.65 | $0.43 |
| Sonnet + Sonnet | $0.31 | $0.93 | $0.62 |
| Sonnet + Opus | $0.52 | $1.56 | $1.04 |
| Opus + Opus | $0.62 | $1.85 | $1.24 |
| Fable + Fable | $1.19 | $3.56 | $2.38 |

- A proposal that the user rejects costs only the propose row: about $0.10 AI on Sonnet 5.5 ($0.29 in credits at ×3), or half a cent on Haiku 5.5.
- Caching does most of the saving. The same Sonnet apply run without caching is 250,000 × $2/M + $0.09 = $0.59, against $0.21 with caching.
- Output tokens are the second driver. Thinking tokens bill as output. Keep the proposal short and ask for edits with `Edit` (small replacements), not full-file rewrites with `Write`.
- Model split: use Sonnet 5.5 for apply. Use Haiku 5.5 or Sonnet 5.5 for propose. Haiku makes a rejected proposal almost free, but a weak plan causes a bad apply, and the user approves the plan, so plan quality matters. A safe start is Sonnet for both, then test Haiku for propose on real requests. Keep Opus 5.5 as a retry tier, as fix steps do today.
- Fable 5.2 is not an engine tier. Its input price ($8) is above the engine's highest known rate ($4), so the meter would under-count it. Adding it needs a new tier entry first. The estimate shows little reason to use it for small theme edits.
- Phase-to-phase caching does not pay. The apply call has different tools (and maybe a different model), and a tool change invalidates the cache. So pass the approved proposal to the apply run as a short text, not as the whole propose conversation. The 5-minute TTL the engine uses today is enough inside one run.
- A 1-hour cache between propose and confirm is a weak bet. On Sonnet 5.5 it adds about $0.036 to each propose call (24,000 × $1.50/M) to save about $0.058 only if the user confirms within the hour and the tools and model are the same.
- Long sessions get expensive after idle gaps. A session history of 100,000 tokens costs $0.25 on Sonnet 5.5 ($0.50 on Opus 5.5) just to re-cache after 5 idle minutes. Haiku 5.5 becomes 5× dearer above 100,000 prompt tokens. Do not replay the full raw history. Start each propose run from the current files, the last few visible messages and a short summary of earlier changes.
- A `count_tokens` call before each message is optional. The engine already reserves the worst case before every request. Token counting gives input size only, so the user-facing promise should be a maximum ("this step can cost up to X credits"), which is the hold, not an exact price.
- Do not rely on forced `tool_choice` to make the model return the proposal object (see Gaps in section 1). Use `output_config.format` with a JSON schema for the final answer of the propose run, or one `strict: true` tool with `tool_choice: auto`, and treat a run that ends without a valid proposal as "no proposal".
- The Batch API discount does not fit an interactive chat.

### Gaps
- Real token sizes of Manasites theme files were not measured (read-only task, no API calls). The estimate can be off by a factor of two in either direction for large headers.
- The structured outputs page was cut off before the part about `refusal` and `max_tokens` stops and the limit on strict tools. Check that part before relying on schema-valid output in every case.
- The engine's own measured cost per fix step would be the best real benchmark. The ledger files exist, but I did not open them.
- The markup has two values in the material. The task says ×3. [docs/HOSTED.md](../../../docs/HOSTED.md) shows `CLOUD_CREDIT_MARKUP` with a default of 2, and [cloud/src/credits.ts](../../../cloud/src/credits.ts) takes the admin setting `creditMarkup` (1 to 20) first. I could not see the live admin setting. Both columns are in the table above.

## 4. Confirmation protocol: how to make "nothing changes without a yes" enforceable in code

### Takeaway
Do not ask the model to wait. Make it unable to write. The propose run has no write tools, the "yes" is an HTTP call that names a stored proposal id, and the apply run can write only the files in that proposal, only if they are unchanged since the proposal.

### Cited Findings
- Anthropic's own locked-down pattern is a read-only tool list plus a mode that never asks: `allowedTools: ["Read","Glob","Grep"]` with `permissionMode: "dontAsk"`. Removing a tool from the request (`disallowedTools`) removes its definition, so the model cannot call it. — [Agent SDK permissions](https://code.claude.com/docs/en/agent-sdk/permissions)
- In SDK plan mode, shell commands can still run through the auto-mode classifier. Plan mode is not the same as "no tool can change anything". — [Agent SDK permissions](https://code.claude.com/docs/en/agent-sdk/permissions)
- For approvals that take a long time, the documented way is to end the process and resume later (`PreToolUse` hook with `defer`), not to keep a callback waiting. — [Agent SDK user input](https://code.claude.com/docs/en/agent-sdk/user-input)
- Claude Code turns a plan into action only through fixed choices ("Yes, …", "No, keep planning"), not through free text that the model reads. — [Claude Code permission modes](https://code.claude.com/docs/en/permission-modes)
- Lovable does the same in a product: "Plan mode never modifies your code." The plan is saved as a file (`.lovable/plan.md`), stays editable until approval, and an **Approve** button switches to Build mode and starts the work. — [Lovable plan mode](https://docs.lovable.dev/features/plan-mode)
- The engine has a read-only tool set and validates every tool input before it runs. — [engine/src/tools/index.ts](../../../engine/src/tools/index.ts)
- The engine refuses a write when the file changed after the model read it, and confines paths to the workspace. — [engine/src/tools/fs.ts](../../../engine/src/tools/fs.ts)
- The server already compares local files with Shopify by MD5 (`syncStatus()` compares the local MD5 with the asset `checksum`). `config/settings_data.json` never matches because Shopify rewrites it. — [server/factory/theme-sync.ts](../../../server/factory/theme-sync.ts)
- A strict JSON schema can force the shape of the proposal object. — [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)

### Inferences

**State machine for one proposal:** `proposed → confirmed → applying → applied`, with side exits `rejected`, `superseded`, `expired`, `failed`, `reverted`.

1. **Propose run.** The server starts a run with `Read`, `Glob`, `Grep` only, limited to the theme folders. There is no `Write`, `Edit`, `Bash`, `Agent` or network tool in the request. The run ends with a proposal object: a plain-language summary, and a file list where each entry has `path`, `action` (`modify`, `create`, `delete`) and one line that says what changes.
2. **Store.** The server saves the proposal with an id, the session id, the build id, the theme id, a hash of each listed file as it is now (`null` for a file to create), a cost ceiling for the apply step, and an expiry time. The server computes the hashes; the model does not supply them.
3. **Wait.** No process waits. The chat shows the plan with Approve and Reject buttons.
4. **Confirm.** The "yes" is `POST …/proposals/:id/confirm` from the logged-in owner of the build. The server checks: the account owns the build; the proposal is `proposed` and is the newest one in the session; it is not expired; every listed file still has the stored hash; no build, check or fix run is active (section 8); the credit hold succeeds (section 5). The status change `proposed → confirmed` is one atomic database update, so a double click applies once.
5. **Apply run.** The server snapshots the listed files (section 7), then starts a run with `Read`, `Write`, `Edit`. A wrapper around `Write` and `Edit` rejects every path that is not in the proposal's file list. The proposal text is the task. The model gets no Shopify token and no shell.
6. **Server checks after the run.** The server lists every changed file in the theme folders. If a file outside the list changed, it restores the snapshot and marks the proposal `failed`. It then runs validation and pushes only the changed files (section 6). On any failure it restores the snapshot.
7. **Report.** The chat shows the real diff per file, the charge, and an Undo button.

- Text is never a "yes". If the user types "yes" in the chat box, the client can call the confirm endpoint when exactly one open proposal exists. If the text has anything more ("yes, but on the left"), it is a new message, the old proposal becomes `superseded`, and a new propose run starts. A model reply can never set `confirmed`.
- The rule holds even if the model is tricked by a prompt inside an image or a theme file, because the propose run has no tool that writes.
- Expiry rules: a fixed TTL (24 hours is a reasonable start), any change to a listed file, a new proposal in the same session, the start of a build or fix run on the same build, or a theme that is now published.
- When the apply run needs a file that is not in the list, the tool error should say "not in the approved plan". The run ends, and the chat shows an amended proposal for a new approval. To make this rare, tell the propose run to list every file, including new snippets and assets.
- Two variants of "exactly what it will change":
  - **Plan first (two AI runs).** The user approves a written plan with a file list; the exact diff appears after apply, with Undo. A rejected plan costs little. This matches the owner's wording and what Lovable and Claude Code do.
  - **Edit in a shadow copy (one AI run).** The model edits a copy of the files; the user sees the exact diff; "yes" only copies the files and pushes. Nothing can differ between the approved text and the result, and confirm needs no AI. But a rejected proposal costs the full edit price, the user cannot see a rendered preview before the push, and most customers do not read diffs.
  - Start with plan first. Show the real diff after apply.
- Keep one open proposal per session. It makes "which yes belongs to which plan" impossible to confuse.

### Gaps
- I found no public description of how Lovable, Bolt, v0 or Replit enforce their plan modes on the server (tool removal or prompt only). Their docs describe the user-visible behaviour only.
- Whether the engine CLI can take a path allow-list for `Write` and `Edit` was not checked. This is likely new code in the tool wrapper.

## 5. Storage: data model for sessions, messages, attachments, proposals and applied changes; images; per-account limits

### Takeaway
Keep chat data in the web app's Postgres database next to the build, keep images and snapshots as files in the account's build folder, and charge each AI run through the existing Cloud hold with a new reference per chat run.

### Cited Findings
- The web app uses Postgres (`pg` pool) with numbered migrations; the newest are `007_hosted_accounts.sql` and `008_build_stores.sql`. — [server/db.ts](../../../server/db.ts)
- "Every build, saved store, upload and preview carries its account". A request for another account's build answers 404. Upload limits are 60,000 files and 1 GB. Accounts live in the Cloud. Builds at the same time per plan: Solo 1, Studio 2, Agency 3, web credits 1, owner 3; the server runs 3. — [docs/HOSTED.md](../../../docs/HOSTED.md)
- The Cloud keeps a ledger of signed micro-dollars. `placeHold(ctx, accountId, ref, usd, note)` is idempotent per (account, ref) and answers 402 `INSUFFICIENT_CREDITS`, 409 `HOLD_CLOSED` or 403 `ACCOUNT_PAUSED`. `settleHold` charges `min(hold, engine cost × markup)`. `releaseHold` frees a hold. Holds expire after 48 hours. `usageReport` shows AI cost, charge and margin per hold. — [cloud/src/credits.ts](../../../cloud/src/credits.ts)
- AI usage is logged to `ai-usage.jsonl`, and server-wide AI caps are set with `MANASITES_AI_DAILY_CAP_USD` and the monthly setting. — [docs/HOSTED.md](../../../docs/HOSTED.md)
- The web app places one hold per build run with ref `job-${job.id}-run-${run}`. It computes engine cost as `engineSpent(jobId) − hold.ledgerBefore`. It settles when the scheduler goes idle and sweeps every 60 seconds. Owner builds hold nothing. `assertSpendAllowed` enforces server-wide daily and monthly AI caps. — [server/hosted/billing.ts](../../../server/hosted/billing.ts)
- Open holds and charges are stored in two settings rows, `hosted_holds` and `hosted_charges`, keyed by job id (one hold per build). — [server/hosted/holds.ts](../../../server/hosted/holds.ts)
- A run needs at least $1 of free credit: `MIN_RUN_USD = 1`. — [server/hosted/accounts.ts](../../../server/hosted/accounts.ts)
- The engine ledger line has `{v, at, session, model, kind, usd, input, output, cacheRead, cacheWrite}`. `CostMeter` takes its own `ledgerPath`, `sessionId` and `tags`. — [engine/src/cost.ts](../../../engine/src/cost.ts)
- The engine keeps model history append-only so the cache and the preserved thinking blocks stay valid. — [engine/src/agent.ts](../../../engine/src/agent.ts)
- Anthropic image limits that bound uploads: 10 MB per image in base64 form, 8000×8000 px, lower pixel limits above 20 images per request. — [Vision](https://platform.claude.com/docs/en/build-with-claude/vision)
- Anthropic Files API files are not scoped to an end user and are not eligible for zero data retention. — [Files API](https://platform.claude.com/docs/en/build-with-claude/files)
- Comparable billing rules: Lovable charges a Plan mode message "one credit, plus the cost of any subagent research", bills the approved build separately, charges a stopped request "for work completed so far", and does not charge a request stopped before any project change. — [Lovable plan mode](https://docs.lovable.dev/features/plan-mode), [Lovable plans and credits](https://docs.lovable.dev/introduction/plans-and-credits)
- Lovable's example prices per request: "Make the button gray" 0.50 credits, "Remove the footer" 0.90, "Add authentication" 1.20, "Build a landing page with images" 2.00. — [Lovable plans and credits](https://docs.lovable.dev/introduction/plans-and-credits)

### Inferences

**Tables (a new migration `009`).**

| Table | Main columns |
|---|---|
| `chat_sessions` | id, job_id, account_id, title, status, created_at, last_message_at |
| `chat_messages` | id, session_id, seq, role, text, status, created_at |
| `chat_runs` | id, message_id, phase, model, hold_ref, engine_usd, charged_micros, tokens, end_status |
| `chat_attachments` | id, message_id, account_id, kind, path, mime, bytes, width, height, sha256 |
| `chat_proposals` | id, session_id, message_id, status, summary, files, base_hashes, theme_id, expires_at |
| `chat_changes` | id, proposal_id, job_id, snapshot_path, files, validation, pushed_at, reverted_at |

- `chat_messages.role` is `user`, `assistant` or `event` (for "applied", "undone", "expired"). The table holds only what the user sees.
- `chat_runs` has one row per AI run (`phase` = `propose` or `apply`). It links the engine cost and the Cloud charge to a message. This table is the answer to "what did this message cost".
- `chat_proposals.files` and `base_hashes` are JSON. `chat_changes.files` holds path, hash before, hash after and "existed before" per file.
- Add `account_id` to every row and filter every query by it, as builds do today (404 for another account).
- Keep the raw model transcript (tool calls, thinking blocks) out of the user tables. If a session replays model history, store it as an append-only JSONL file per session and never edit it. If each run starts fresh from files plus a summary (the cheaper choice in section 3), the raw transcript is only a debug log.

**Files.**
- Store attachments and snapshots in the account's build folder, outside the theme folders, for example `factory/chat/<sessionId>/attachments/` and `factory/chat/snapshots/<changeId>/`. Then the existing per-account folder rules, the 1 GB limit and build deletion cover them.
- Save two forms of each image: the resized copy that goes to the model, and optionally the original. The resized copy is enough for the chat history view. Dropping the original cuts storage and privacy exposure.
- Never serve an image by a guessable public URL. Serve it through an authenticated route that checks the account.
- Check the real file type from the bytes, re-encode the image on the server, and strip metadata. Reject SVG and other formats the API does not take.

**Credits.**
- Use one hold per AI run with a ref the Cloud has not seen, for example `chat-<sessionId>-<messageSeq>-propose` and `chat-<sessionId>-<messageSeq>-apply`. `placeHold` is idempotent per ref, so a retried request cannot double-charge.
- Set the engine cap for the run to hold ÷ markup, as build runs do. Because `settleHold` charges at most the hold, the hold is the maximum price the UI can show before the user clicks.
- The settings rows `hosted_holds` and `hosted_charges` are keyed by job id. A chat hold needs its own key (or the new `chat_runs` table) so it does not overwrite a build's hold.
- Give each chat run its own engine ledger file. Build settlement uses `engineSpent(jobId) − ledgerBefore`; chat lines in the same ledger would be charged twice.
- `MIN_RUN_USD = 1` is too high as a gate for a message that costs about $0.30 in credits. Chat needs a smaller minimum, for example the propose hold itself.
- Suggested starting holds (assumption, tune with real data): propose cap $0.25 of AI on Sonnet 5.5; apply cap equal to the existing step caps ($1.00 Sonnet, $1.50 Opus). The unused part returns at settle.
- Charge a propose run even when the user rejects the plan. Lovable does the same. Do not charge when a run fails before any AI call (lock busy, no credits, file check failed).
- Settle right after each run ends, not on scheduler idle, so the chat can show the charge with the reply.
- Write every chat AI call to the shared usage log (`ai-usage.jsonl`) with a `chat` tag. `CostMeter` already takes `usageLogPath` and `tags`, and the project rule in the repo's `CLAUDE.md` says every AI call must be visible on the Usage page.
- The new tables need a database migration. The project rules say the owner must approve migrations and Cloud deploys first.

**Limits per account (starting values, all assumptions).**
- 4 images per message, 7 MB each before resize.
- One running chat run per build and one per account (or the plan's build count).
- A cap on messages per session (for example 40), then "start a new chat", to stop history growth.
- A daily chat spend cap per account, under the server-wide caps that `assertSpendAllowed` already enforces.
- Retention: delete attachments and snapshots when the build is deleted, and delete attachments of idle sessions after a fixed time (for example 90 days). State this in the privacy text.

### Gaps
- I found no official guidance on retention periods for user images in AI products. The values above are engineering choices, not sourced rules.
- I did not read the Cloud's database schema or check whether the Cloud should store chat usage itself (it already stores holds and charges per ref).
- The privacy policy and terms of Manasites were not read; they must mention that reference images go to the AI provider.
- Anthropic's data retention terms for API inputs were not read.

## 6. Safety on Shopify: unpublished theme only, validation before push, rate limits, no checkout, no publish

### Takeaway
Keep the Shopify token away from the model. The server alone pushes, re-checks the theme role before every push, validates files first, sends only the changed files, and handles 429. Two things are missing in server code today: Theme Check and 429 retry.

### Cited Findings

**Unpublished theme only**
- `draftTheme()` reads `dev_theme_id` from `qa/state/theme.json`, fetches the theme and throws "Refusing to sync: that theme is the live theme." when `theme.role === 'main'`. `uploadToDraft()` checks the role again and uploads in the order layout, config, locales, snippets, blocks, assets, sections, templates. It has an `allowLive` option. — [server/factory/theme-sync.ts](../../../server/factory/theme-sync.ts)
- The recipe tells the build agent: "Never push anything to the published (MAIN / live) theme. Every push targets the dev theme in `qa/state/theme.json`". This is a prompt rule. — [cloud/recipe/common/header.md](../../../cloud/recipe/common/header.md)
- The app's scopes are `read_themes,write_themes`; the default API version is `2026-07`. — [server/config.ts](../../../server/config.ts)
- Theme roles are MAIN (live), UNPUBLISHED, DEMO and DEVELOPMENT. Mutations on themes include `themeCreate`, `themeDuplicate`, `themePublish` and `themeUpdate`. — [OnlineStoreTheme](https://shopify.dev/docs/api/admin-graphql/latest/objects/OnlineStoreTheme)
- A build workspace holds an `API.txt` file next to the theme folders. I saw the name in a directory listing of a local dev build folder on 2026-12-05 and did not open the file. — [.hosted-dev/builds](../../../.hosted-dev/builds)

**APIs and limits**
- "The REST Admin API is a legacy API as of October 1, 2024". "Starting April 1, 2025, all new public apps must be built exclusively with the GraphQL Admin API". "In most cases, you shouldn't use the Asset resource". Asset PUT maps to `themeFilesUpsert` or `themeFilesCopy`; DELETE maps to `themeFilesDelete`. The asset `checksum` is MD5 and "May be null if an asset has not been updated recently". Deleting a required file gives 403. — [REST Asset resource](https://shopify.dev/docs/api/admin-rest/latest/resources/asset)
- `themeFilesUpsert` "Creates or updates theme files in an online store theme". It needs `write_themes` and "an exemption from Shopify to modify theme files". It takes a "maximum of 50 files in a single request". Bodies can be TEXT, BASE64 or URL. It returns `upsertedThemeFiles`, `job` and `userErrors`. — [themeFilesUpsert](https://shopify.dev/docs/api/admin-graphql/latest/mutations/themeFilesUpsert)
- REST limits: bucket of 40 requests that leaks 2 per second on standard plans (Advanced 4 per second; Plus bucket 400 at 20 per second). The header `X-Shopify-Shop-Api-Call-Limit` shows use (for example `32/40`). Over the limit, Shopify answers `429 Too Many Requests` with a `Retry-After` header in seconds. — [REST rate limits](https://shopify.dev/docs/api/admin-rest/usage/rate-limits)
- GraphQL limits: restore rate of 100 points per second on standard plans (200 Advanced, 1,000 Plus). One query can cost at most 1,000 points. A mutation costs 10 points by default. `extensions.cost.throttleStatus` reports `maximumAvailable`, `currentlyAvailable` and `restoreRate`. — [GraphQL rate limits](https://shopify.dev/docs/apps/build/apis/graphql-admin/rate-limits)
- Shopify uses a leaky bucket, recommends a one-second backoff, and may lower limits for a time. — [API limits](https://shopify.dev/docs/api/usage/limits)
- Server path today: `uploadToDraft()` PUTs each file with REST `assets.json` and sleeps 550 ms per file "to stay under the Admin API rate limit". It has no 429 retry. — [server/factory/theme-sync.ts](../../../server/factory/theme-sync.ts)
- Workspace script: `push.mjs` has an `ONLY=a,b` filter ("push only edited files; never bulk-push blindly"), 429 backoff of 600 ms × attempt for up to 6 tries, 2 uploads at a time with 350 ms pacing, and sends binary files as base64 `attachment`. — [templates/factory/workspace/push.mjs](../../../templates/factory/workspace/push.mjs)

**Validation**
- Theme Check is Shopify's linter for Liquid and JSON in themes. It runs in the CLI, in CI and in the language server. — [Theme Check](https://shopify.dev/docs/storefronts/themes/tools/theme-check)
- Command: `shopify theme check` with `--path`, `--output json|text`, `--fail-level error|suggestion|style`, `--auto-correct`, `--config`, `--list`. The exit code is 1 when a finding reaches the fail level. — [Theme Check commands](https://shopify.dev/docs/storefronts/themes/tools/theme-check/commands)
- Checks and severities as read: `LiquidHTMLSyntaxError` (error), `JSONSyntaxError` (error), `ValidSchema` (warning; "invalid JSON in schema tags"), `ValidSchemaName` (error), `ValidSettingsKey` (error), `ValidBlockTarget` (error), `ValidLocalBlocks` (error), `JSONMissingBlock` (error), `UniqueSettingId` (error), `MissingAsset` (error), `MissingTemplate` (warning), `UnknownFilter` (error), `UndefinedObject` (error), `TranslationKeyExists` (error), `AssetSizeJavaScript` and `AssetSizeCSS` (error), `ParserBlockingScript` (error), `DeprecatedFilter` (warning). — [Theme Check checks](https://shopify.dev/docs/storefronts/themes/tools/theme-check/checks)

### Inferences
- The model must never hold the Shopify token. In builds, the engine runs `push.mjs` through `Bash`, and the "never push to the live theme" rule is prompt text. In chat, give the model no `Bash`, and let the server push with `theme-sync.ts`. Then "never publish" and "unpublished theme only" are code rules, not instructions.
- Limit the chat model's file tools to the theme folders (`layout`, `sections`, `blocks`, `snippets`, `templates`, `config`, `locales`, `assets`). The workspace root also holds `API.txt`, so workspace confinement alone is not enough.
- Call the role check right before every chat push, and never pass `allowLive`. A customer can publish the build theme in Shopify admin at any time. Then the chat must stop with a clear message ("this theme is now live; chat edits are off"). A small gap remains between the check and the upload; it cannot be closed from outside Shopify.
- The server should contain no call to `themePublish` and no theme role update in any chat path. Add a test that searches the chat code for them.
- Validate in this order before a push, and restore the snapshot on any failure:
  1. Parse the `{% schema %}` block of each changed section or block file with `JSON.parse`. This is needed as its own gate because `ValidSchema` is only a warning, so `--fail-level error` can let bad schema JSON pass.
  2. `JSON.parse` each changed `.json` template, config and locale file.
  3. Run `shopify theme check --path <theme> --output json --fail-level error` and fail on errors in the changed files only. Old findings in untouched files should not block a chat edit.
  4. Push. Treat any non-2xx answer as a failed apply.
- Give the validation errors back to the model for one or two repair turns inside the same apply run and the same budget, then give up and restore.
- Add 429 handling to the server push: wait for `Retry-After`, retry a few times, and read `X-Shopify-Shop-Api-Call-Limit` to slow down. A chat edit changes 1 to 5 files, so the 40-request bucket is not a problem by itself, but a build and a chat on the same store share the bucket.
- Push order matters for a new snippet or asset: send snippets and assets before the section that uses them. `uploadToDraft()` already orders folders this way.
- Be careful with `config/settings_data.json` and `templates/*.json`. The merchant changes them in the theme editor, and Shopify rewrites `settings_data.json`. For store builds, compare the remote checksum with the last synced one before overwriting these files; if the remote changed, pull it first or stop. A header menu edit should normally not touch them.
- Platform risk: the REST Asset API is legacy, and the GraphQL replacement needs an exemption from Shopify. Ask for the exemption early. With `themeFilesUpsert`, a chat edit fits in one call (50 files) and costs about 10 points.
- Checkout is out of reach by design: the token has only theme scopes, and the chat model has no network tool.

### Gaps
- No server or engine code calls Theme Check today (a search found it only in the recipe, `push.mjs`, docs and the engine prompt). Whether the Shopify CLI is installed on the production server was not checked.
- I did not verify a programmatic Node API for Theme Check (for example a `theme-check-node` package). The CLI is documented; the package was not read.
- Whether Shopify rejects a section upload with invalid schema JSON (and with which status and message) was not checked on a docs page.
- The current status of `checkout.liquid` was not researched.
- The GraphQL throttle error code and HTTP status, theme file size limits and the theme limits page ([Theme limits](https://shopify.dev/docs/storefronts/themes/architecture/limits), found but not read) are open.
- Whether Manasites already has the theme-files exemption was not checked.

## 7. Undo and history: snapshots before each apply, one-click restore, and how comparable tools do checkpoints

### Takeaway
Take your own snapshot of the files before each apply; Shopify gives no usable version API for this. Restore is a server action with no AI call: write the old files back, validate, push those files. Nothing like this exists in the repo today.

### Cited Findings
- Shopify admin has a per-file **Timeline** view. It "restores one existing file at a time", "doesn't restore an entire theme", "can't recover deleted theme files", and "Timeline history is finite, so older versions might not be available". "Asset files, such as images, CSS, JavaScript, and fonts in the **assets** folder, don't have Timeline history." Shopify's advice is: "Duplicate your theme to create a backup copy". — [Shopify Help: editing theme code](https://help.shopify.com/en/manual/online-store/themes/customizing-themes/edit-code/edit-theme-code)
- The `OnlineStoreTheme` object has `id`, `name`, `role`, `processing`, `createdAt`, `updatedAt`, `files` and more. The page shows no file version or history field. — [OnlineStoreTheme](https://shopify.dev/docs/api/admin-graphql/latest/objects/OnlineStoreTheme)
- `themeDuplicate` "Duplicates a theme." It takes `id` and an optional `name`, returns `newTheme` and `userErrors`, and "The user needs write_themes and an exemption from Shopify to modify themes." — [themeDuplicate](https://shopify.dev/docs/api/admin-graphql/latest/mutations/themeDuplicate)
- Shopify's help center says Basic, Grow and Advanced stores can add up to 20 themes (from a search summary of the page; the page was not opened). — [Shopify Help: adding themes](https://help.shopify.com/en/manual/online-store/themes/adding-themes)
- Claude Code: every prompt creates a checkpoint; it keeps the 100 most recent; snapshots are deleted after about 30 days; `/rewind` restores code, conversation or both; changes made by Bash commands are not tracked; checkpoints are "Not a replacement for version control". — [Claude Code checkpointing](https://code.claude.com/docs/en/checkpointing)
- Agent SDK: `enableFileCheckpointing: true` and `rewindFiles(checkpointId)`. It tracks only Write, Edit and NotebookEdit. It does not track Bash or sub-agent edits. It covers local files only and does not rewind the conversation. — [Agent SDK file checkpointing](https://code.claude.com/docs/en/agent-sdk/file-checkpointing)
- Lovable: "Every change Lovable makes to your project creates a version automatically"; "There is no save button." A revert restores the whole project; single parts cannot be reverted. The chat is not erased. "It does not restore or roll back your database data." Versions can be bookmarked. Reverted work is not refunded: "Credits pay for the work Lovable performs". — [Lovable history](https://docs.lovable.dev/features/projects/history)
- Replit: a checkpoint is "a complete snapshot of your Replit App state created automatically by Agent at key development milestones". "Rollback to here" removes later changes. The development database is rolled back only when the user selects it. Each checkpoint creates a Git commit and appears in the Git pane. — [Replit checkpoints and rollbacks](https://docs.replit.com/core-concepts/agent/checkpoints-and-rollbacks)
- Bolt: version history with "Restore this version"; versions can be renamed or bookmarked; a second way restores from the chat history. "Restoring to an earlier project version will not change your current Bolt or Supabase databases." — [Bolt rollback and backup](https://support.bolt.new/building/using-bolt/rollback-backup)
- In the repo, fix-round keep-or-undo verdicts are "LOG ONLY since 2026-12-02: nothing is undone". — [server/factory/fix-steps.ts](../../../server/factory/fix-steps.ts)
- A listing of a local dev build workspace (taken on 2026-12-05) shows the theme folders, `factory`, `qa`, `react_files`, `.claude` and `API.txt`, and no `.git` folder. — [.hosted-dev/builds](../../../.hosted-dev/builds)

### Inferences
- Shopify's Timeline is not a base for a product undo. It is an admin screen, it has no API that I could find, it skips the `assets` folder (where the CSS and JS of a side menu live), and it cannot bring back deleted files.
- `themeDuplicate` before every chat edit is too heavy. It needs an exemption, each copy uses one of the store's 20 theme slots, and it copies the whole theme for a 3-file change.
- Recommended: a file snapshot per apply. Before the apply run, copy each file in the proposal to `factory/chat/snapshots/<changeId>/` and record per file: path, hash before, and "existed before". After the run, record the hash after. Mark files that the run created, so undo deletes them locally and in the theme.
- A local git repo per build is the stronger option later. It gives diffs and history with no extra code, and Replit shows the pattern (one commit per checkpoint). It needs care first: the workspace holds `API.txt`, `react_files/` and `qa/`, so a strict `.gitignore` is needed, and git must be on the server. Start with file snapshots; they need nothing new.
- Restore rules that avoid conflicts: offer "Undo" on the newest change, and "Restore to this point" on older ones. "Restore to this point" brings back every file changed after that point, as Lovable and Replit do for whole projects. Do not offer undo of one middle change; later edits to the same file would be lost without notice.
- Make restore a forward step. Take a snapshot first, write the old files, validate, push those files, and add a `reverted` event to the chat. Then a restore can be undone too, and history is never deleted.
- Before a restore, check that the current file hashes equal the "hash after" values of the newest change. If someone edited the files in between (a fix run, the Shopify editor), warn the user first.
- A restore needs no AI call. Charge no credits for it. Keep the charge for the reverted edit, as Lovable does.
- Restore must take the same lock as apply (section 8) and pass the same theme role check (section 6).
- Keep snapshots as long as the build exists, with a cap (for example the last 50 changes per build). Claude Code keeps 100 checkpoints for about 30 days as a reference point.
- The conversation does not rewind. After a restore, the next propose run reads the files again, so it sees the restored state.

### Gaps
- I found no documented Admin API for theme file versions. I checked the `OnlineStoreTheme` page and the help center page only; the `OnlineStoreThemeFile` object page was not read.
- An earlier search summary said Bolt restores "without using tokens"; the Bolt page I opened does not say whether a restore uses tokens. Treat it as unconfirmed. — [Bolt version history](https://support.bolt.new/concepts/version-history-github)
- The theme limit for Shopify Plus (a third-party page says 100) is unconfirmed.
- Whether `themeDuplicate` is asynchronous and how long it takes was not stated on its page.

## 8. Concurrency: what happens if a build or QA run is still running on the same theme; locking

### Takeaway
Allow one writer per build at a time. Refuse a chat apply while a build, check or fix run is active, as the sync and fix routes already do, and run chat applies through one queue per workspace.

### Cited Findings
- `FactoryScheduler` tracks running jobs (`isRunning(jobId)`), has a FIFO queue, an `onIdle` listener and a queue pause. — [server/factory/scheduler.ts](../../../server/factory/scheduler.ts)
- Active statuses are `['scaffolding', 'cloning', 'qa_running', 'fixing']`. — [server/factory/types.ts](../../../server/factory/types.ts)
- Existing routes already refuse work on a busy build with HTTP 409: `POST /jobs/:id/sync` answers "The build is running — its own uploads are in progress."; `POST /jobs/:id/fix` answers "This build is busy — stop it first." when the job runs or its status is queued, scaffolding, cloning, qa_running or fixing; `POST /jobs/:id/rebuild` answers "Job is currently running." A new job is refused when another active job targets the same shop. — [server/factory/routes.ts](../../../server/factory/routes.ts)
- `step-service.ts` has a per-workspace promise queue, `serialized(workspace, work)`: "One request at a time per workspace". It writes its state file atomically (temp file, then rename). — [server/factory/step-service.ts](../../../server/factory/step-service.ts)
- The engine's write tools refuse a file that changed since the model read it. — [engine/src/tools/fs.ts](../../../engine/src/tools/fs.ts)
- Shopify rate limits are per app and store, so two processes that push to one store share one bucket. — [REST rate limits](https://shopify.dev/docs/api/admin-rest/usage/rate-limits)
- Plans limit builds at the same time (Solo 1, Studio 2, Agency 3; server 3). — [docs/HOSTED.md](../../../docs/HOSTED.md)

### Inferences
- Rule: a build has one writer. Writers are a build run, a check or fix run, a manual sync, a chat apply and a restore.
- Confirm and restore endpoints should answer 409 with a plain message ("This build is busy. Try again when it finishes.") when `factoryScheduler.isRunning(jobId)` is true or the status is in the active list or `queued`. This is the same test the fix route uses.
- The other direction needs a guard too. Starting a build, check, fix or sync must be refused (or must wait) while a chat apply or restore runs. Add a small "chat busy" flag per job that those routes read, or register the chat apply with the scheduler as a short job.
- Run each chat apply, validation, push and restore inside one `serialized(workspace, …)` call, so two confirms on one build cannot interleave.
- Take the lock in the database when the web app runs more than one process: an atomic status update on the proposal row plus a per-job lock row or a Postgres advisory lock. The in-memory queue protects one process only.
- A propose run may start while a build runs, because it only reads. But the files will change under it, and the proposal will expire at confirm time by the hash check. It is kinder to refuse the propose run too, and say why, so the user does not pay for a plan that expires.
- Hold the lock for the whole apply: snapshot, AI run, validation, push, record. Set a hard time limit (the AI run already has turn and cost caps), and release the lock in a `finally` path. On server restart, mark `applying` proposals as `failed` and restore their snapshots.
- Stop button: pass the abort signal to the engine run, then restore the snapshot. A half-applied edit must never stay on disk.
- Decide whether a chat run counts as one of the plan's "builds at the same time". Chat runs are short, so a separate small server-wide pool (for example 3 chat runs) keeps builds from blocking chat and chat from starving builds.
- The build theme can also change outside Manasites (the merchant's theme editor). The lock cannot stop that; the checksum comparison before push (section 6) is the guard.

### Gaps
- I did not check how many Node processes serve the web app in production, so I cannot say whether the in-memory queue is enough.
- I did not read how the scheduler recovers jobs after a restart, so the recovery rule above is a proposal.
- Memory and CPU headroom for chat runs next to 3 builds on the server was not measured.

## 9. How comparable products (Lovable, Bolt, v0, Replit Agent) structure this backend

### Takeaway
None of the four documents its server internals. Their user docs agree on a common shape: a separate plan mode that cannot change code, an explicit approve action, a version per change with whole-project restore, and charges for planning that are not refunded on revert.

### Cited Findings

**Lovable**
- "Plan mode never modifies your code." A plan has an overview, key decisions, the parts involved and step-by-step order. The working plan is the file `.lovable/plan.md`; after approval it moves to `.lovable/plan/` as a dated file. The user can edit the plan until approval. **Approve** switches to Build mode and starts the work. — [Lovable plan mode](https://docs.lovable.dev/features/plan-mode)
- Each Plan mode message costs "one credit, plus the cost of any subagent research". Approval is billed separately as Build mode work. — [Lovable plan mode](https://docs.lovable.dev/features/plan-mode)
- Build mode is usage-based: 0.50 credits for "Make the button gray", 0.90 for "Remove the footer", 1.20 for "Add authentication", 2.00 for "Build a landing page with images". A stopped request is charged for work done so far. Chat mode is priced per message, usually a fraction of a credit. — [Lovable plans and credits](https://docs.lovable.dev/introduction/plans-and-credits)
- Every change creates a version; revert restores the whole project, keeps the chat, does not touch database data, and does not refund credits. — [Lovable history](https://docs.lovable.dev/features/projects/history)

**Bolt**
- Version history lets the user preview and restore a version, rename it or bookmark it. Backups are "saved copies of your project, created automatically or manually". Restore does not change Bolt or Supabase databases. Other ways back are the chat history, a zip download and GitHub. — [Bolt rollback and backup](https://support.bolt.new/building/using-bolt/rollback-backup)
- Search summaries (pages not opened) say Bolt's Plan Mode plans without changing code, has full project context, reads the database read-only, and uses far fewer tokens than Build mode. — [Bolt plan mode](https://support.bolt.new/best-practices/plan-mode), [Bolt discussion mode](https://support.bolt.new/docs/discussion-mode)

**Replit Agent**
- Checkpoints are created after a finished feature, at milestones, after tested stable states and before risky fixes. A checkpoint holds files, AI conversation context, settings, Agent memory and database contents. Rollback returns files, conversation and configuration to that state; the development database only on request; production databases never. Each checkpoint is a Git commit. The docs mention "transparent cost tracking per checkpoint". — [Replit checkpoints and rollbacks](https://docs.replit.com/core-concepts/agent/checkpoints-and-rollbacks)
- Search summaries (pages not opened) say Replit uses effort-based pricing, bills every Agent interaction including Plan Mode, and that a simple change is one checkpoint, typically under $0.25. — [Replit AI billing](https://docs.replit.com/billing/ai-billing), [Replit effort-based pricing](https://replit.com/blog/effort-based-pricing)

**v0**
- v0 uses prepaid credits. Premium is $20 per month with $20 of credits; Plus is $30 per user per month; Business is $100 per user per month with $30 of credits. Paid plans get $2 of daily login credits. Usage is counted in input and output tokens, and chat history and source files count as input, so longer chats cost more. The page lists no per-model token prices and does not mention prompt caching. — [v0 pricing](https://v0.app/docs/pricing)

### Inferences
- The owner's request matches the market pattern: plan mode, an approve button, then build mode. Manasites can use the same words in the UI ("Plan", "Approve", "History", "Restore").
- Three of the four tools tie a restore point to each AI change and keep the chat after a restore. Manasites should do the same: one `chat_changes` row and one snapshot per apply.
- Pricing is where they differ. Lovable shows a price per request in credits. Replit bills by effort per checkpoint. v0 bills raw tokens. Manasites already bills AI cost × markup, which is closest to Replit and v0. The estimate in section 3 puts a simple edit at about $0.65 to $0.93 in credits at ×3. Replit's "typically under $0.25" for a simple change, if the search summary is right, is a price point to compare against.
- All of them charge for planning. Charging the propose run is normal. Lovable's rule "stopped before any change is not charged" is a fair model for failed or blocked runs.
- "Restore does not touch data" maps to Shopify as: undo restores theme files only. It does not undo changes that the merchant made in the theme editor or to store data. Say this next to the Undo button.
- Lovable saves the plan as a file inside the project. The Manasites equivalent is the stored proposal row, which also gives an audit trail of what the user approved and when.

### Gaps
- No vendor publishes its backend design for these features (agent loop, storage schema, locking, how plan mode is enforced). Everything above is user-visible behaviour.
- Bolt's and Replit's plan-mode and billing facts marked "search summaries" were not confirmed on the opened pages.
- v0's revert behaviour and whether a revert refunds credits were not found in official docs.
- Cursor, Windsurf and Shopify's own AI theme tools were out of scope and not researched.

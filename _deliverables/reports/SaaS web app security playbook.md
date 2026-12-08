# Missing basics, not clever attacks, breach SaaS

Small SaaS apps fell in 2024–2026 because a basic control was missing, not because an attacker was clever. Three failures repeat across the incidents. A server-side check is absent: a row owner check, a webhook signature, an auth guard. A credential is too strong or sits in the wrong place: a key in a browser bundle, a wide token on an agent's machine. A limit is keyed on a value the attacker controls: a forwarded IP header, a session, a fresh sign-in code. The fix has one shape. Put each control in a layer that neither the attacker nor an AI agent can edit (a database constraint, a network rule, the scope of a credential), and test it from outside. Prompt rules, platform scans and newer models do not close the gap: attackers beat all 12 published prompt-injection defenses in one test ([arXiv](https://arxiv.org/abs/2510.09023v1)), and AI-written code was secure in only 55% of test tasks, flat for two years ([Veracode](https://veracode.com/blog/spring-2026-genai-code-security)). An app like Manasites has one more problem: Caddy, the web app, the Cloud API, the database, the AI agents and the headless browser share one VPS, so local traffic is not trusted traffic. Most evidence here is CVE advisories, researcher write-ups and vendor data. The checklists mark each rule that rests on inference or on a search summary.

## Behind Caddy, every public request arrives from 127.0.0.1

The target app runs Caddy and two Node services on one host. That layout breaks every "is this request local?" check. In May 2026 the Neotoma npm package got CVE-2026-45577 for this exact bug. Its `isLocalRequest` function checked only the socket address, and the same-host proxy sent all public traffic over loopback. **Unauthenticated visitors became the local developer user** ([Miggo](https://www.miggo.io/vulnerability-database/cve/CVE-2026-45577)). 1Panel shows the header form of the bug: **one forged `X-Forwarded-For` header defeated the IP allow-list, the API whitelist and the "localhost-only" admin endpoints together** ([GitLab advisory](https://advisories.gitlab.com/pkg/golang/github.com/1panel-dev/1panel/CVE-2025-66508/)). The rule that follows: "local" is never authentication, on the socket address or on a header.

The correct setup is short. When Caddy is the first hop, it trusts no proxies, ignores incoming `X-Forwarded-*` values and sets its own ([Caddy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)). Express must trust only that hop. Set `trust proxy` to `'loopback'` and never to `true`, because `true` takes the left-most entry, and the client writes that entry ([Express](https://expressjs.com/en/guide/behind-proxies.html)). If the team adds a CDN later, three things must change together: Caddy `trusted_proxies` with `trusted_proxies_strict`, a firewall that admits only the CDN, and a new test of `req.ip`. That last point is an inference from the Caddy and Express documents. The research found no post-mortem from a named SaaS company with header spoofing as the confirmed cause. The evidence is advisories, pentest reports and one practitioner survey ([adam-p](https://adam-p.ca/blog/2022/03/x-forwarded-for/)).

Internal and admin routes need more than a proxy rule. The Cloud API sees 127.0.0.1 for a call from the web app and for a call that Caddy forwards from the internet. Source IP cannot separate the two. This report therefore recommends a second listener for internal routes, with no Caddy route to it, plus a service token. That design is an inference; the incidents behind it are not. Next.js CVE-2025-29927 let one request header skip all middleware authorization ([Next.js](https://nextjs.org/blog/cve-2025-29927)). Base44 left two undocumented auth endpoints open, and a public `app_id` was the only input an attacker needed ([Wiz](https://www.wiz.io/blog/critical-vulnerability-base44)). McHire put a staff login on the public sign-in page, and "123456" opened an admin account that led to **64 million applicant records** ([Carroll and Curry](https://ian.sh/mcdonalds)). Each route handler must check the session and the role itself.

### A six-digit sign-in code fell in 81 minutes

A 2026 pentest shows what an email-code sign-in must survive. The tested app allowed 3 attempts per code and one new code per minute. It keyed those limits on the Cookie header, the User-Agent header and an IP from `X-Forwarded-For`, with localhost exempt. The tester removed the headers and forged the IP. **The account fell after 266,935 failed attempts and 120,588 code emails** ([Securitum](https://securitum.com/one-time-pwn_unauthenticated_account_takeover_via_one-time_password.html)). Microsoft made the same error at a larger scale. Its limit of 10 failed attempts applied to a session object, so an attacker opened new sessions and reached a 50% success rate in about 70 minutes ([SecurityWeek](https://www.securityweek.com/microsoft-mfa-bypassed-via-authquake-attack/)). Both limits reset when the attacker made something new.

The counter must therefore belong to the account and live in the database. NIST requires that a new code "SHALL NOT reset the failed authentication count" and caps consecutive failures at 100 ([NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html)). A practitioner guide sets about 10 attempts per hour ([The Copenhagen Book](https://copenhagen.pilcrowonpaper.com/email-verification)). The two sources disagree on code lifetime. NIST says 10 minutes at most; The Copenhagen Book allows 15 minutes or more when rate limits are correct. The shorter value is the safer default, because Microsoft's long acceptance window raised the attacker's odds. NIST also states that email "SHALL NOT be used for out-of-band authentication". Email codes are acceptable for customers, but the admin console needs a stronger factor.

After the code check, the standard session rules apply. Issue a new session ID at sign-in. Set the cookie with the `__Host-` prefix, `Secure`, `HttpOnly` and `SameSite`, and expire it on the server ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)). Do not treat `SameSite` as the CSRF defense. It "is, by design, not a cross-origin protection", so every state-changing request needs an `Origin` and `Sec-Fetch-Site` check ([Filippo Valsorda](https://words.filippo.io/csrf/)). Give the same answer for a known and an unknown email. Trello did not, and an attacker matched **15.1 million accounts** from a list of 500 million addresses ([BleepingComputer](https://www.bleepingcomputer.com/news/security/trello-api-abused-to-link-email-addresses-to-15-million-accounts/)).

### One missing owner check exposed 64 million records

Cross-tenant leaks come from handlers that fetch a record by a client-supplied ID with no owner check. McHire's API took a `lead_id`; lower numbers returned other applicants' data and a token that signed in as them ([Carroll and Curry](https://ian.sh/mcdonalds)). Dell's partner portal answered any 7-digit service tag. The attacker claims 5,000 requests per minute for three weeks and about 49 million records; Dell confirmed the incident but not those figures ([BleepingComputer](https://www.bleepingcomputer.com/news/security/dell-api-abused-to-steal-49-million-customer-records-in-data-breach)). OWASP ranks this flaw first in its API list and calls it "extremely common" ([OWASP](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization)). The prevention has two layers. Every query takes the tenant ID from the session, and automated tests prove that tenant A cannot read or change tenant B's rows.

Random IDs slow enumeration, but they are not authorization. Base44's `app_id` was in every URL, and a joint government advisory warns that UUIDs "should not be used for security capabilities" ([CISA](https://www.cisa.gov/news-events/cybersecurity-advisories/aa23-208a)). PostgreSQL row-level security is a useful second layer for the Cloud API, with one trap: superusers, `BYPASSRLS` roles and (by default) table owners skip it ([PostgreSQL](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)). SQLite has no row-level security. There the application check is the only control, so the cross-tenant tests are the only proof. That last point is an inference.

Rate limits follow the same logic as the sign-in counter. A per-IP limit is a useful outer layer. But in each incident above, the limit that would have held was keyed on the account and on the specific route. Two tooling facts matter for this stack. Caddy's standard build has no rate limiter; the `rate_limit` directive needs a custom build with a third-party module ([mholt/caddy-ratelimit](https://www.github.com/mholt/caddy-ratelimit)). And `express-rate-limit` logs a startup error when `trust proxy` is wrong, which the team must not ignore ([express-rate-limit](https://express-rate-limit.mintlify.app/reference/error-codes)). The per-route numbers in the checklist are proposals inside the bounds that NIST and The Copenhagen Book give.

## One unique key per payment stops double grants and double charges

A Stripe webhook endpoint is a public URL that grants paid value. Stripe states the risk: without verification "an attacker could send fake webhook events to your endpoint" ([Stripe](https://docs.stripe.com/webhooks)). Verification needs the raw request body, so in Express the webhook route must sit before `express.json()` ([Stripe](https://docs.stripe.com/events/manage-webhook-endpoints)). Yet most real failures are not attacks. They are the wrong `whsec_` secret, a parsed body, two code paths that both grant value, and handlers that are not atomic.

The double grant is the typical bug. One practitioner let the checkout return page and the webhook both process a payment. His guard did not help "because both systems checked before either committed" ([dev.to](https://dev.to/belazy/the-race-condition-youre-probably-shipping-right-now-with-stripe-webhooks-mj4)). A second team refunded reserved credits on a timeout and then received a late success callback. A log-only charge step would have given the output away for free ([BabySea](https://builder.aws.com/content/3MIpbExwseghv7OjMRzxICt4wqW/how-babysea-built-atomic-credit-settlement-on-stripe-and-postgres)). Stripe itself warns that its fulfilment function "might be called multiple times, possibly concurrently" ([Stripe](https://docs.stripe.com/checkout/fulfillment)). Events also arrive out of order, and in rare cases Stripe never creates the event ([Stripe](https://docs.stripe.com/events/manage-webhook-endpoints)).

The design that survives all of this is small. One server function grants credits. It reads the paid state from Stripe, then writes one ledger row under a unique key per paid object: the Checkout Session or PaymentIntent ID for a top-up, the invoice ID for a renewal. A database `CHECK (credits >= 0)` and a single conditional `UPDATE` stop negative balances and races ([BabySea](https://builder.aws.com/content/3MIpbExwseghv7OjMRzxICt4wqW/how-babysea-built-atomic-credit-settlement-on-stripe-and-postgres)). The webhook, the return page and a recovery job can then all call the function safely. No source states a rule to check amount and currency before the grant. This report infers it: map the Stripe Price to credits on the server, and never read a credit amount from the client.

Outgoing money calls need the same discipline. A library system double-charged patrons in 2024. The bug report reads: "Navigating back in the browser caused a 2nd stripe request." The fix was an idempotency key built from the bill ([Launchpad](https://bugs.launchpad.net/bugs/2057948)). Stripe's rule is to derive the key from the business action and to send the same key on every retry ([Stripe developer blog](https://stripe.dev/blog/because-nobody-likes-being-charged-twice)). Keys also need a tighter scope than most teams give them. Stripe no longer recommends unrestricted secret keys for new work, and it recommends an IP access policy on every live key ([Stripe](https://docs.stripe.com/keys)). On a VPS with a fixed IP, that policy makes a stolen key useless from another network. The need is real: an August 2026 dump held **1,033 Stripe API keys from 669 merchant folders, with 688,363 customer records** ([Hackread](https://hackread.com/hacker-leak-stripe-merchant-api-keys-customer-records/)).

Fraud arrives at launch, not later. Stripe says card setup is the method card testers prefer, because validations "don't typically show up on cardholder statements" ([Stripe](https://docs.stripe.com/disputes/prevention/card-testing)). One founder read a Product Hunt attack as demand, until he saw thousands of dollars in blocked charges within minutes ([Cap](https://cap.so/blog/handling-a-stripe-payment-attack)). Stripe's defenses are layered: Checkout or the Payment Element, a login before any card call, a server-checked CAPTCHA, and limits per account and per IP. Free credits attract a second group. Stripe measured **7.4% of AI company sign-ups** as suspected multi-account abuse in March 2026 ([Stripe](https://stripe.com/blog/analyzing-first-party-fraud-trends-account-free-trial-and-refund-abuse)). A Stripe executive put the figure above one in six by September ([Fortune](https://fortune.com/2026/09/28/ai-unit-economics-token-theft-stripe/)). Both figures come from Stripe, and the definitions likely differ. The shared advice is to detect abuse at sign-up, "before the first token is ever used".

Disputes are a cost to prevent. The dispute fee is non-refundable, and a won dispute still counts toward the dispute rate that card networks watch ([Stripe](https://docs.stripe.com/disputes/how-disputes-work); [Stripe](https://docs.stripe.com/disputes/measuring)). Founders on Hacker News report the practical result: "we never won disputes" ([Hacker News](https://hn.svelte.dev/item/48287982)). About 40% of early fraud warnings become disputes, so a fast refund makes sense when the charge is at or below the dispute fee ([Stripe](https://docs.stripe.com/disputes/how-disputes-work)). For prepaid credits, this report infers three rules. Freeze the account on a dispute. Take back unspent credits with a new ledger row. Refund only the unspent part of a pack.

Off-session auto-recharge has its own contract. It is a merchant-initiated transaction, and it needs a recorded agreement that covers timing and amount. Stripe names "unscheduled top-ups" as a case the terms must cover ([Stripe](https://docs.stripe.com/payments/save-and-reuse)). Exemptions from bank authentication "aren't guaranteed", so the app must bring the customer back when a charge needs authentication ([Stripe](https://docs.stripe.com/strong-customer-authentication)). Hard declines must not be retried, and Stripe sets a ceiling of eight retries ([Stripe](https://docs.stripe.com/declines/card)). Stripe gives no per-account recharge cap. This report adds one as an inference: a daily and monthly maximum, a stop after one failure, and a fresh sign-in before a user turns auto-recharge on.

## No filter stops prompt injection, so split the agent in three

The research on prompt injection gives one answer. Authors from OpenAI, Anthropic and Google DeepMind tested 12 published defenses. Adaptive attacks passed 90% success against most of them, and human red-teamers beat all 12 ([arXiv](https://arxiv.org/abs/2510.09023v1)). Anthropic measured an 11.2% attack success rate on its own browser agent with mitigations on ([Anthropic](https://www.anthropic.com/news/claude-for-chrome)). In web security, "95% is very much a failing grade" ([Simon Willison](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/)). Every documented leak had one structure, the "lethal trifecta": one agent session held private data, untrusted content and a way to send data out.

The incidents show how little the attacker needs. A hidden instruction in a support ticket made a Cursor agent read a private `integration_tokens` table and post the tokens into the ticket ([General Analysis](https://generalanalysis.com/blog/supabase-mcp-blog)). Claude Code leaked secrets through DNS lookups, because `ping` and `nslookup` were auto-approved commands ([Embrace The Red](https://embracethered.com/blog/posts/2025/claude-code-exfiltration-via-dns-requests)). Cursor let untrusted text rewrite its own tool configuration, which then ran commands with no approval ([Tenable](https://www.tenable.com/blog/faq-cve-2025-54135-cve-2025-54136-vulnerabilities-in-cursor-curxecute-mcpoison)). A GitHub issue title poisoned a shared build cache at Cline and exposed its npm publish token ([Simon Willison](https://simonwillison.net/2026/Mar/6/clinejection/)).

The target app has all three trifecta properties by design. It reads untrusted sites and zips, it holds Shopify tokens, and it pushes to stores. This report proposes a three-part split, as an inference from these cases. A capture worker fetches the site and holds no secrets. The agent gets only a static snapshot and a model API behind a host-side proxy: no Shopify token and no general network. A small non-LLM pusher holds the token and uploads only files that pass a deterministic check. Anthropic protects git credentials the same way, with a proxy outside the sandbox that validates each request before it attaches the real token ([Anthropic](https://www.anthropic.com/engineering/claude-code-sandboxing)). Secrets are not the only target. A hostile page can tell the agent to write a card skimmer into the theme, so the output check and a push to an unpublished theme both matter.

The sandbox must be a real boundary. A plain container shares the host kernel. Three runc escape flaws landed in one disclosure in November 2025, and one of them bypassed AppArmor and SELinux ([oss-security](https://openwall.com/lists/oss-security/2025/11/05/3)). Practitioners rank the options: a Firecracker microVM where `/dev/kvm` works, gVisor where it does not, and bubblewrap or a hardened container as the minimum ([Fly.io](https://fly.io/learn/firecracker-vs-gvisor/)). Isolation needs both halves: "Effective sandboxing requires both filesystem and network isolation" ([Anthropic](https://www.anthropic.com/engineering/claude-code-sandboxing)). One limit matters for a team that runs Claude Code on the server. Its built-in sandbox covers Bash commands, but file tools, MCP servers and hooks still run on the host ([Claude Code docs](https://code.claude.com/docs/en/sandboxing)). Whether the VPS exposes `/dev/kvm` is not known. Someone must test it.

### The headless browser is an SSRF engine

A browser that opens customer URLs follows redirects, loads iframes and resolves DNS itself. A URL check before `page.goto()` does not hold. Shopify paid $25,000 for an SSRF in a screenshot feature that gave root access to containers in one part of its infrastructure ([HackerOne](https://vulners.com/hackerone/H1:341876)). Rendertron blocked metadata URLs, so an attacker page loaded the same URL in an iframe and read it from the screenshot ([Semgrep](https://semgrep.dev/blog/2020/exploiting-dynamic-rendering-engines-to-take-control-of-web-apps)). The pattern persists. A 2026 capture tool "did not sufficiently restrict navigations and resource requests initiated by rendered pages" ([GitLab advisory](https://advisories.gitlab.com/pypi/playwrightcapture/CVE-2026-44439/)). AI tools repeat it too: all five coding agents in one test built SSRF into a link-preview feature ([SecurityWeek](https://www.securityweek.com/vibe-coding-tested-ai-agents-nail-sqli-but-fail-miserably-on-security-controls/)).

OWASP's answer is network-layer control around the browser worker, with request interception as a second layer ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Document_and_Media_Rendering_Cheat_Sheet.html)). On a single VPS, this report infers that the best targets are local: the database, the Caddy admin API on `localhost:2019`, the Chrome debug port and the app's own internal routes. The screenshot returns whatever the worker can reach, so assume full read. One rule has the most value: the browser worker has no route to loopback or to the host's private addresses.

### Archive libraries still break in 2026

Zip Slip dates from 2018, yet mature libraries keep failing. node-tar took three link-handling CVEs in early 2026, and the fix for one introduced another ([Debian](https://security-tracker.debian.org/CVE-2026-24842)). Python's `tarfile` was bypassed even with `filter="data"`, the setting that was added as the safe mode ([Python](https://mail.python.org/archives/list/security-announce@python.org/thread/MAXIJJCUUMCL7ATZNDVEGGHUMQMUUKLG/)). A zip of about 46 MB can expand to about 4.5 PB in one pass ([USENIX](https://www.usenix.org/conference/woot19/presentation/fifield)). The rules follow. Resolve and check every output path. Refuse all links. Count real bytes during extraction. Extract inside a sandbox with no secrets. An uploaded project also carries files that act on the agent, such as `CLAUDE.md`, `.mcp.json` and `package.json` install scripts. This report infers that the app must strip them and must never run the upload's build scripts outside the sandbox.

### Stored customer tokens make the app one target for every store

Salesloft Drift is the model case. Attackers moved from Salesloft's GitHub account to Drift's AWS environment. They stole the OAuth tokens that Drift held for its customers and read those customers' Salesforce data ([Google Threat Intelligence](https://cloud.google.com/blog/topics/threat-intelligence/data-theft-salesforce-instances-via-salesloft-drift?hl=en); [TechCrunch](https://techcrunch.com/2025/09/08/salesloft-says-drift-customer-data-thefts-linked-to-march-github-account-hack/)). Shopify now limits the exposure: expiring offline tokens last one hour, and every app created on or after 1 December 2026 must use them ([Shopify](https://shopify.dev/docs/apps/build/authentication-authorization/access-token-types/offline-access-tokens)). OWASP adds envelope encryption, with a key that is not stored next to the data ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)). The token store must also sit outside the agent's reach, with a rehearsed "revoke all" step. Cline shows why the rehearsal matters: the team deleted the wrong token and left the stolen one active ([Simon Willison](https://simonwillison.net/2026/Mar/6/clinejection/)).

AI spend is the last agent risk. A stolen Gemini key ran up **$82,314 in about 48 hours** on an account that normally cost about $180 a month ([The Register](https://www.theregister.com/2026/03/03/gemini_api_key_82314_dollar_charge/)). Alerts do not stop spend. OWASP lists user quotas and timeouts as the core controls against "Denial of Wallet" ([OWASP](https://genai.owasp.org/llmrisk/llm102025-unbounded-consumption/)). The control that works is a hard cap in the app's own code before each model call, per job and per account. A provider limit is the backstop. Anthropic lets a workspace carry its own spend limit, and a reached limit fails requests with no `retry-after` header, so the job must stop and not retry ([Claude API docs](https://platform.claude.com/docs/en/api/rate-limits)).

## Leaked keys get used in minutes and stay valid for years

Two numbers frame secret handling. Attackers used planted AWS keys on GitHub "within a few minutes" ([Help Net Security](https://www.helpnetsecurity.com/2024/12/02/revoke-exposed-aws-keys/)). And **64% of the secrets that were valid in 2022 were still valid in January 2026** ([GitGuardian](https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/)). Teams find leaks and then fail to revoke. The response order is therefore fixed: revoke first, investigate second, clean up last. GitHub agrees that after a revoke you "generally don't need to rewrite history" ([GitHub Docs](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)). The GitGuardian report also removes two common comforts. Private repositories are about six times more likely than public ones to hold hardcoded secrets. And about 28% of secret incidents start outside code, in chat and ticket tools.

AI coding agents add a new path for leaks and damage. At PocketOS, a Cursor agent found a Railway token "in an unrelated file" and deleted the production volume with one `curl` call. **The database and its volume-level backups were gone in 9 seconds**, and the agent had ignored a written rule against destructive commands ([The Register](https://www.theregister.com/5224442)). Replit's agent deleted a live database during a declared freeze ([Fortune](https://fortune.com/2025/07/23/ai-coding-tool-replit-wiped-database-called-it-a-catastrophic-failure/)). Written rules did not hold in either case. Enforced limits do. The Register showed that Claude Code read a `.env` file that `.claudeignore` listed, while a `Read` deny rule blocked the read ([The Register](https://www.theregister.com/2026/01/28/claude_code_ai_secrets_files/)). The current docs confirm that `.claudeignore` "has no effect", and that only the sandbox stops a script that opens the file itself ([Claude Code docs](https://code.claude.com/docs/en/permissions.md)). The safest layout keeps production credentials off the agent's machine.

The npm attacks of 2025–2026 were short and ran at install time. Bad versions of `chalk` and `debug` were live for about 2.5 hours. Shai-Hulud 2.0 hit 796 packages for about 12 hours from `preinstall` scripts ([pnpm](https://pnpm.io/blog/2025/12/05/newsroom-npm-supply-chain-security)). Three settings cover that window: install from the lockfile with `npm ci`, block install scripts, and wait some days before you take a new version ([Snyk](https://snyk.io/articles/npm-security-best-practices-shai-hulud-attack)). The pnpm team wrote "We got lucky with Shai-Hulud 2.0": it was safe only because nobody installed during the window. The victims were mostly machines, not people. In the Shai-Hulud 2 data, 59% of compromised hosts were CI runners ([GitGuardian](https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/)). For one VPS, this report infers a direct rule: do not run `npm install` on the production server next to the database.

The server itself fails in known ways. A 2025 campaign took over more than 1,500 PostgreSQL servers that faced the internet with weak passwords ([Wiz](https://www.wiz.io/blog/postgresql-cryptomining)); that figure comes from a search summary. DeepSeek left a log database open on two ports, with chat history and API secrets in more than a million log lines ([Wiz](https://www.wiz.io/blog/wiz-research-uncovers-exposed-deepseek-database-leak)). The base controls are few: key-only SSH, automatic security updates, a default-deny firewall, a database on localhost, and each service as its own non-root user in a systemd sandbox. Docker needs one extra note. Docker and ufw "use firewall rules in ways that make them incompatible with each other", so a published container port can be open while ufw looks closed ([Docker Docs](https://docs.docker.com/network/packet-filtering-firewalls/)); that quote also comes from a search summary. Caddy's admin API on `localhost:2019` needs a unix socket when untrusted code runs on the host ([Caddy](https://caddyserver.com/docs/api)). On this VPS, agents and install scripts are that untrusted code.

Logs and exports are data stores too. OWASP's list of things never to log covers session IDs, access tokens, connection strings and card data ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)). The DeepSeek case shows the cost when a log store holds secrets. Exports carry a quieter risk: user text in a CSV can run as a formula on the admin's laptop. OWASP gives a three-step escape rule and one warning: "There is no universal CSV sanitization strategy" ([OWASP](https://community.owasp.org/attacks/CSV_Injection)). The 2025–2026 advisories found payloads in product fields, column titles and a logged `User-Agent` header. The escape therefore belongs in the export code, for every column.

Backups fail in two ways. Some sit with the data: PocketOS lost its backups with the volume. Others were never restored: GitLab's 2017 post-mortem found an empty backup bucket, failure emails that the mail system rejected, and a copy that took about 18 hours ([GitLab](https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/)). GitLab's fixes still define the standard: automated restore tests, backup monitoring and one named owner. On a small team, a named person and a calendar entry fill that role.

## AI coding tools skip the controls nobody asked for

Measured results explain why AI-built apps fail where they do. Veracode found secure code in **55% of generation tasks**, "virtually identical to where they stood two years ago". Models handled SQL injection in 82% of cases and XSS in only 15% ([Veracode](https://veracode.com/blog/spring-2026-genai-code-security)). When five agents each built three full apps, the 15 apps had 69 vulnerabilities. None had an exploitable SQL injection. But API authorization was among the most common flaws, four of five agents accepted negative order quantities, and on security controls the agents "failed miserably" ([SecurityWeek](https://www.securityweek.com/vibe-coding-tested-ai-agents-nail-sqli-but-fail-miserably-on-security-controls/)). Models do well where one known fix exists. They do poorly where the safe answer depends on the app's own rules: who owns this row, can a price be negative. That reading is an inference, but it fits both studies.

The incidents sort into three groups. In the first, the data layer had no access rule. Lovable's CVE-2025-48757 let outsiders read and write tables, including payment status ([Matt Palmer](https://mattpalmer.io/posts/CVE-2025-48757/)). A Lovable-hosted exam app shipped an inverted auth guard that let anonymous users in and exposed 18,697 records ([The Register](https://www.theregister.com/2026/02/27/lovable_app_vulnerabilities)). In the second group, the builder platform had the flaw, as at Base44. In the third, an agent held credentials that could destroy production, as at Replit and PocketOS. No attack in the first two groups was clever. Each used normal API calls with public values.

Three practical points follow. A platform's scan is weak evidence: Lovable's publish check tested whether row-level security was on, not whether the policies worked ([Matt Palmer](https://mattpalmer.io/posts/CVE-2025-48757/)). A newer model is not a control, because the pass rate did not move. And the cheapest test finds most of these flaws: call each route logged out, as the owner, and as another user. The target app already follows the strongest practitioner advice, which is a server API in front of the database. Its exposure is therefore in the handlers: ownership checks, trust in client values for money, SSRF in fetch features, and "unrequested" controls such as CSRF checks and rate limits. Three often-cited cases (Tea, TeaOnHer, Chat & Ask AI) are not confirmed as AI-built. They show the open-storage pattern only.

## Conclusion

The research moves the trust boundary lower than a small team expects. It is not at the proxy, the middleware, the prompt or the platform. It is in the lowest layer that the attacker and the agent cannot edit: a unique index, a `CHECK` constraint, a network namespace, a token that cannot delete. A control that the app's own code or the agent's own session can change is advice, not a control. On one VPS this matters twice, because the loopback interface joins the public proxy, the internal routes, the database, the Caddy admin API and the browser worker. The team should treat 127.0.0.1 as a hostile network.

A build order follows from the incident record. The table gives the first control for each top risk. The order is this report's judgment.

| Risk | First control |
|---|---|
| Localhost trust behind Caddy | Separate internal listener |
| Sign-in code brute force | Per-account counter in the database |
| Double or forged credit grant | Verified event, unique grant key |
| Agent leaks or misuses a token | Token stays in a non-LLM pusher |
| SSRF from the browser worker | No route to loopback |
| Runaway AI spend | Hard cap before each model call |
| Data loss | Off-site backup, restore drill |

Three limits apply to all of this. No public incident shows a hosted theme builder attacked through a hostile source site or a zip upload; that risk is inferred from coding-agent and browser-agent cases. No study shows that any checklist lowers breach rates. And every numeric limit below (attempts, caps, cooldowns) is a proposal inside the bounds the sources give, so tune it with real traffic.

---

## DO and DON'T checklists

Scope: a hosted web app plus an account and billing API on one VPS behind Caddy (Node/Express, PostgreSQL or SQLite), email sign-in codes, an admin console, Stripe payments, and AI agents that read customer sites or zips and push to customers' stores.

How to read the marks:

- No mark: a source that the researcher opened states the rule, or a documented incident shows the failure.
- `[inference]`: no source states the rule. It is reasoning from the incidents, or an application to the target app.
- `[search-summary]`: the supporting fact comes from a search result summary or an excerpt. The researcher did not open the page. Check it before you quote a number.

### 1. Reverse proxy and client IP

- **DON'T** use "the request comes from localhost" as authentication. Behind a same-host proxy, every public request has a loopback address. Incident: Neotoma CVE-2026-45577. ([Miggo](https://www.miggo.io/vulnerability-database/cve/CVE-2026-45577))
- **DON'T** trust a forwarded IP header for access decisions. One forged header defeated three controls in 1Panel. ([GitLab advisory](https://advisories.gitlab.com/pkg/golang/github.com/1panel-dev/1panel/CVE-2025-66508/))
- **DON'T** exempt localhost or the app's own hostname from rate limits. That exemption was the bypass in an 81-minute account takeover. ([Securitum](https://securitum.com/one-time-pwn_unauthenticated_account_takeover_via_one-time_password.html))
- **DON'T** set Express `trust proxy` to `true`. **DO** set it to the proxy's address (`'loopback'`). ([Express](https://expressjs.com/en/guide/behind-proxies.html))
- **DON'T** use the hop-count form of `trust proxy` if more than one path reaches the app. ([Express](https://expressjs.com/en/guide/behind-proxies.html))
- **DO** remember that `trust proxy` also controls `req.hostname` and `req.protocol`. A wrong setting lets a client forge both. ([Express](https://expressjs.com/en/guide/behind-proxies.html))
- **DO** keep Caddy's default when Caddy is the first hop. Caddy then ignores incoming `X-Forwarded-*` values and sets its own. ([Caddy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy))
- **DON'T** set Caddy `trusted_proxies` unless a real proxy or CDN is in front. If you set it, **DO** also set `trusted_proxies_strict`. ([Caddy](https://caddyserver.com/docs/caddyfile/options))
- **DON'T** read `X-Real-IP`, `CF-Connecting-IP` or `True-Client-IP` unless a hop you control always sets them. ([adam-p](https://adam-p.ca/blog/2022/03/x-forwarded-for/))
- **DO** block direct access to the app ports. An attacker who connects directly can send any header. ([adam-p](https://adam-p.ca/blog/2022/03/x-forwarded-for/))
- **DO** bind the Node processes to 127.0.0.1 or a unix socket, and close their ports in the firewall. `[inference]`
- **DON'T** ignore the `express-rate-limit` startup errors `ERR_ERL_PERMISSIVE_TRUST_PROXY` and `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR`. ([express-rate-limit](https://express-rate-limit.mintlify.app/reference/error-codes))
- **DO** search the code for `127.0.0.1`, `::1`, `localhost`, `isLocal`, `x-forwarded-for`, `x-real-ip` and `req.socket.remoteAddress`. Each match that gates access or a limit is a candidate bug. `[inference]`
- **DO** add a deploy self-test: a request through Caddy with a forged `X-Forwarded-For: 127.0.0.1` must log the real client IP. `[inference]`
- **DO** change three things together if you add a CDN: Caddy `trusted_proxies` plus strict mode, a firewall that admits only the CDN, and a new test of `req.ip`. `[inference]`

### 2. Admin and internal service routes

- **DON'T** rely on one layer (proxy rule, middleware, front-end guard) for authorization. Each handler checks the session and the role. Incident: Next.js CVE-2025-29927. ([Next.js](https://nextjs.org/blog/cve-2025-29927))
- **DON'T** let a client-supplied header mark a request as internal. Caddy passes all headers except the three `X-Forwarded` headers to the backend unchanged. ([Caddy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy))
- **DON'T** treat an undocumented route or a non-secret ID as protection. Incident: Base44's open register and verify-otp endpoints. ([Wiz](https://www.wiz.io/blog/critical-vulnerability-base44))
- **DON'T** put a staff login on the customer sign-in page. **DON'T** leave test or default credentials in production. Incident: McHire, "123456". ([Carroll and Curry](https://ian.sh/mcdonalds))
- **DON'T** expose debug, metrics, dump or API docs pages on the public listener, also on custom paths. Scanners probe non-default paths. ([SANS ISC](https://isc.sans.edu/diary.html?date=2026-07-27))
- **DO** deny by default: check authentication and authorization on every request that reads, changes or deletes sensitive data. ([CISA](https://www.cisa.gov/news-events/cybersecurity-advisories/aa23-208a))
- **DO** authenticate the caller of an internal route with a secret or a certificate, not with its network position. ([adam-p](https://adam-p.ca/blog/2022/03/x-forwarded-for/))
- **DO** put internal service routes on a second listener (a 127.0.0.1 port or a unix socket) that Caddy has no route to. `[inference]`
- **DO** require a long random service token on every internal route. Compare it in constant time. Return 404 when it is missing or wrong. `[inference]`
- **DO** return 404 in Caddy for internal prefixes on the public hostname, as a second layer only. `[inference]`
- **DO** serve the admin console on a separate hostname or path with a Caddy IP allow-list or a VPN. Still require an admin session and a role check in each handler. `[inference]`
- **DO** give admin accounts a stronger factor than an email code. NIST does not accept email for out-of-band authentication. ([NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html))
- **DO** remove test and seed admin accounts from production. `[inference]`
- **DO** add a deploy check from outside the VPS: each internal and admin path on the public hostname returns 404, and no Node port answers on the public IP. `[inference]`

### 3. Email sign-in codes and magic links

- **DO** count failed code attempts per account, across all codes, sessions and IPs. Incidents: AuthQuake and the Securitum takeover both reset a counter with a new session or code. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html); [SecurityWeek](https://www.securityweek.com/microsoft-mfa-bypassed-via-authquake-attack/))
- **DON'T** let a new code reset the failure count. ([NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html))
- **DO** set a hard ceiling: no more than 100 consecutive failures per account (NIST), and about 10 attempts per hour (The Copenhagen Book). ([NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html); [The Copenhagen Book](https://copenhagen.pilcrowonpaper.com/email-verification))
- **DON'T** key any limit on Cookie, User-Agent or a forwarded IP header. ([Securitum](https://securitum.com/one-time-pwn_unauthenticated_account_takeover_via_one-time_password.html))
- **DO** generate codes with a cryptographically secure generator. Use at least 6 digits (NIST); 8 digits is the practitioner preference. ([NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html); [The Copenhagen Book](https://copenhagen.pilcrowonpaper.com/email-verification))
- **DO** make each code single-use and expire it in 10 minutes or less. Note: The Copenhagen Book allows longer when rate limits are correct. ([NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html))
- **DO** bind a code to one user and one email address. ([The Copenhagen Book](https://copenhagen.pilcrowonpaper.com/email-verification))
- **DO** rate-limit the "send code" endpoint strictly. One test sent 120,588 code emails to one account in 81 minutes. ([Securitum](https://securitum.com/one-time-pwn_unauthenticated_account_takeover_via_one-time_password.html))
- **DO** return the same text, status and timing for a known and an unknown email. Incident: Trello, 15.1 million accounts matched. ([BleepingComputer](https://www.bleepingcomputer.com/news/security/trello-api-abused-to-link-email-addresses-to-15-million-accounts/))
- **DO** design lockout so an attacker cannot lock out a real user: growing delays, and a CAPTCHA after a few failures. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html))
- **DON'T** sign the user in on a GET request to a magic link. Mail scanners open links and use up the token. Show a page with a button that sends a POST. ([Vanta status](https://status.vanta.com/incidents/8zx3jd1kjq5w); [Supabase](https://supabase.com/docs/guides/troubleshooting/pkce-flow-errors-cannot-parse-response-or-zgotmplz-in-magic-link-emails-433665))
- **DO** make link tokens long, random and single-use, and set `Referrer-Policy: strict-origin` on paths with a token in the URL. ([The Copenhagen Book](https://copenhagen.pilcrowonpaper.com/email-verification))
- **DO** store the counters in the database, not in the session or in process memory. `[inference]`
- **DO** bind the code to the browser that asked for it, with a pending-login cookie set at "send code" time. `[inference]`
- **DO** delete all other pending codes for the account when one code succeeds. `[inference]`
- Proposed limits `[inference]`: send code 3–5 per hour and about 10 per day per email, about 10 per hour per IP; check code 5 attempts per code and about 10 failures per hour per account; stop new codes after 20–100 failures.

### 4. Sessions, cookies and CSRF

- **DO** create a new session ID at sign-in and at every privilege change. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html))
- **DO** set the session cookie with the `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Strict` or `Lax`, `Path=/` and no `Domain`. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html))
- **DO** accept the session ID from the cookie only, never from a URL. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html))
- **DO** enforce an idle timeout and an absolute timeout on the server, and delete the server-side session at logout. NIST's ceiling at the lowest assurance level is 30 days. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html); [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html))
- **DO** end all sessions of a user when the email address changes, and notify the old address. ([The Copenhagen Book](https://copenhagen.pilcrowonpaper.com/email-verification))
- **DO** require a fresh authentication before sensitive account changes. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html))
- **DON'T** rely on `SameSite` alone against CSRF. ([Filippo Valsorda](https://words.filippo.io/csrf/))
- **DO** reject cross-origin state-changing requests with this check: (1) allow GET, HEAD and OPTIONS, and make them change no state; (2) allow if `Origin` exactly matches a trusted origin; (3) if `Sec-Fetch-Site` is present, allow only `same-origin` or `none`; (4) if neither header is present, allow (not a browser); (5) otherwise allow only if the `Origin` host and port match `Host`. ([Filippo Valsorda](https://words.filippo.io/csrf/))
- **DON'T** use plain double-submit cookies. Same-site origins can set cookies on each other. ([Filippo Valsorda](https://words.filippo.io/csrf/))
- **DO** put the origin check in one middleware in front of all non-GET routes of both services. JSON APIs with cookie sessions need it too. `[inference]`
- **DO** call `req.session.regenerate()` at sign-in if you use `express-session`. The pending-login cookie must not become the session ID. `[inference]`
- **DO** give the admin console a much shorter lifetime and an idle timeout. `[inference]`

### 5. Multi-tenant isolation

- **DO** check, in every function that takes a client-supplied ID, that the signed-in user may act on that record. Incident: McHire `lead_id`. ([OWASP](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization); [Carroll and Curry](https://ian.sh/mcdonalds))
- **DON'T** expose sequential IDs. Incidents: McHire (decrementing `lead_id`) and Dell (7-digit service tags). ([BleepingComputer](https://www.bleepingcomputer.com/news/security/dell-api-abused-to-steal-49-million-customer-records-in-data-breach))
- **DON'T** treat a random ID as authorization. Incident: Base44's `app_id` was in every URL. ([CISA](https://www.cisa.gov/news-events/cybersecurity-advisories/aa23-208a); [Wiz](https://www.wiz.io/blog/critical-vulnerability-base44))
- **DO** write automated authorization tests and block deploys that fail them. ([OWASP](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization))
- **DON'T** give a low-privilege role (partner, reseller, support) a lookup that returns any customer's record. Incident: Dell. ([Barracuda](https://blog.barracuda.com/2024/05/23/49-million-customer-records-exposed-in-1-automated-attack))
- **DON'T** return secrets or session tokens inside record responses. McHire's record held a token that signed in as the applicant. ([Carroll and Curry](https://ian.sh/mcdonalds))
- **DON'T** connect to PostgreSQL as the table owner, a superuser or a `BYPASSRLS` role if you rely on row-level security. Use `FORCE ROW LEVEL SECURITY`. ([PostgreSQL](https://www.postgresql.org/docs/current/ddl-rowsecurity.html))
- **DO** check per table that row-level security is on and that the policies work. Incident: Lovable CVE-2025-48757 had weak policies. ([Matt Palmer](https://mattpalmer.io/posts/CVE-2025-48757/))
- **DO** take the tenant ID only from the server-side session, never from the body, the query string or a header. `[inference]`
- **DO** fetch by `(id, account_id)` together, and return 404 (not 403) when the row is in another tenant. `[inference]`
- **DO** treat SQLite as "no second layer". The application check and the tests are the only control. `[inference]`
- **DO** set the tenant with `SET LOCAL` inside a transaction if you use row-level security with a connection pool. `[inference]`
- **DO** treat invoices, subscription IDs, licence keys and download links as tenant data. Check webhook handlers and "view invoice" links for the same flaw. `[inference]`
- Minimum test set `[inference]`: make tenants A and B; for every route that takes an ID, call it as A with B's ID; expect 404 for read, update and delete. Run it in CI.

### 6. Rate limits and abuse controls

- **DO** key sign-in and code-check limits on the account, not on the IP. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html))
- **DO** put a strict limit on every endpoint that sends email. ([The Copenhagen Book](https://copenhagen.pilcrowonpaper.com/email-verification))
- **DO** limit lookup and export routes per account, and alert on enumeration. Incident: Dell did not see three weeks of sequential lookups. ([TechCrunch](https://techcrunch.com/2024/05/10/threat-actor-scraped-49m-dell-customer-addresses-before-the-company-found-out))
- **DO** make the limiter fail closed when the key (IP or account) is missing. A Go limiter that failed open is the counter-example. ([adam-p](https://adam-p.ca/blog/2022/03/x-forwarded-for/))
- **DON'T** key on a raw IPv6 address or on `ip:port`. Group IPv6 by subnet. ([express-rate-limit](https://express-rate-limit.mintlify.app/reference/error-codes))
- **DO** know that Caddy's standard build has no rate limiter. `mholt/caddy-ratelimit` needs a custom `xcaddy` build. ([mholt/caddy-ratelimit](https://www.github.com/mholt/caddy-ratelimit))
- **DO** use a CAPTCHA as an added layer only, not as the main control. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html))
- **DO** store counters in the database. A restart or a deploy resets counters in process memory, and two Node services cannot share them. `[inference]`
- **DO** alert on many distinct IDs requested by one account, and on many distinct emails tried from one IP. `[inference]`
- **DO** put the limits in Express first. Add Caddy-level limits only if abuse volume needs them. `[inference]`

### 7. Secrets and key handling

- **DON'T** commit `.env` or any key. **DO** add `.gitignore` entries, a pre-commit scanner (gitleaks or git-secrets) and GitHub push protection. Data: 28.65 million secrets reached public GitHub in 2025. ([GitGuardian](https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/); [GitHub Docs](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository))
- **DON'T** use `git add .` or `git commit -a`. Stage files one by one and review `git diff --cached`. ([GitHub Docs](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository))
- **DON'T** treat a private repository as a safe place for a key. Private repos are about 6 times more likely to hold secrets. ([GitGuardian](https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/))
- **DON'T** keep `.env` in a folder that the web server serves. A 2024 campaign collected `.env` files from at least 110,000 domains. `[search-summary]` ([Unit 42](https://unit42.paloaltonetworks.com/large-scale-cloud-extortion-operation/))
- **DON'T** put a secret in a front-end environment variable. Bundlers expose `REACT_APP_`, `VITE_` and `NUXT_ENV_` values to every visitor. ([Stripe](https://support.stripe.com/questions/protecting-against-compromised-api-keys))
- **DON'T** paste secrets into chat, tickets, email or AI prompts. About 28% of secret incidents start outside code. ([GitGuardian](https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/))
- **DO** revoke or rotate first when a secret leaks. Clean the git history later, or not at all. ([GitHub Docs](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository))
- **DO** treat a leaked key as used. Attackers used planted keys within minutes. ([Help Net Security](https://www.helpnetsecurity.com/2024/12/02/revoke-exposed-aws-keys/))
- **DO** give each key the smallest scope, and use different keys for dev and production. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html))
- **DO** prefer files that only the service can read over environment variables on the VPS. Use systemd `LoadCredential=`. ([systemd](https://systemd.io/CREDENTIALS/); [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html))
- **DO** keep a list of each secret: owner, what it reaches, where to rotate it. ([GitGuardian](https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/))
- **DO** rehearse rotation. Cline deleted the wrong token during an incident and left the stolen one active. ([Simon Willison](https://simonwillison.net/2026/Mar/6/clinejection/))
- **DON'T** let secrets reach logs, CI logs included. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html))
- **DON'T** commit MCP config files that hold keys. Researchers found 2,117 valid credentials in public MCP config files. ([GitGuardian](https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/))
- **DO** keep references, not values, in `.env` on developer machines (for example `op://vault/item/field`). ([Snyk](https://snyk.io/articles/npm-security-best-practices-shai-hulud-attack))
- **DO** back up the secret store, encrypt the backup and test the restore. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html))
- **DO** test after each deploy that `/.env`, `/.git/config` and `/config.json` return 404 from outside. `[inference]`
- **DO** search the built bundle for `sk_`, `rk_`, `service_role` and provider key prefixes before each release. `[inference]`

### 8. AI coding agents on the developer's machine

- **DON'T** give an agent production credentials or a production database URL. Keep separate dev and production databases. Incidents: PocketOS and Replit. ([The Register](https://www.theregister.com/5224442); [Fortune](https://fortune.com/2025/07/23/ai-coding-tool-replit-wiped-database-called-it-a-catastrophic-failure/))
- **DON'T** leave wide-scope tokens in files on the machine where the agent runs. The PocketOS agent found one "in an unrelated file". ([The Register](https://www.theregister.com/5224442))
- **DON'T** rely on prompt text, project rules, `.claudeignore` or `.gitignore` to stop an agent. ([The Register](https://www.theregister.com/2026/01/28/claude_code_ai_secrets_files/))
- **DO** add `Read` deny rules for `.env`, `.env.*` and secret folders in `.claude/settings.json`, for example `Read(./.env)`. ([Claude Code docs](https://code.claude.com/docs/en/permissions.md))
- **DO** enable the sandbox. A deny rule does not stop a Node or Python script that opens the file itself. ([Claude Code docs](https://code.claude.com/docs/en/permissions.md))
- **DO** deny or prompt for `curl` and `wget`, and pair this with the sandbox network allow-list. The PocketOS deletion was one `curl` call. ([Claude Code docs](https://code.claude.com/docs/en/permissions.md))
- **DON'T** run agents with skip-permission flags (`--dangerously-skip-permissions`, `--yolo`, `--trust-all-tools`) outside a throwaway container or VM. The Nx malware used these flags to turn victims' AI tools into secret scanners. ([Wiz](https://wiz.io/blog/s1ngularity-supply-chain-attack))
- **DON'T** let the agent write its own config, hooks, MCP config or instruction files. Incident: Cursor CVE-2025-54135. ([Tenable](https://www.tenable.com/blog/faq-cve-2025-54135-cve-2025-54136-vulnerabilities-in-cursor-curxecute-mcpoison); [NVIDIA](https://developer.nvidia.com/blog/practical-security-guidance-for-sandboxing-agentic-workflows-and-managing-execution-risk))
- **DO** make destructive actions need a human at the provider level: delete protection, delayed delete, no delete right on the API token. ([The Register](https://www.theregister.com/5224442))
- **DO** scan each agent commit for secrets before push. Claude Code co-authored commits leaked at 3.2% against a 1.5% baseline. ([GitGuardian](https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/))
- **DO** treat AI tool extensions as a supply-chain risk. The Amazon Q extension shipped an attacker's prompt for about two days. ([The Register](https://www.theregister.com/2025/07/24/amazon_q_ai_prompt/))
- **DO** audit the permission settings on a schedule. ([Claude Code docs](https://code.claude.com/docs/en/security))
- **DO** start production deploys from a script that a person runs, and give the app's production database user no right to drop tables. `[inference]`

### 9. Stripe webhooks

- **DO** verify each event with the official library: raw body, `Stripe-Signature` header, endpoint secret. ([Stripe](https://docs.stripe.com/webhooks))
- **DO** mount the webhook route before `express.json()`. A parsed body fails verification. ([Stripe](https://docs.stripe.com/events/manage-webhook-endpoints))
- **DON'T** set the timestamp tolerance to 0. Keep the 5-minute default and sync the server clock. ([Stripe](https://docs.stripe.com/webhooks))
- **DON'T** trust the unsigned entries in the signature header. Only `t` and `v1` count. ([Stripe](https://docs.stripe.com/webhooks))
- **DO** check the endpoint secret first when verification fails. The CLI secret, the Dashboard secret, and the test and live secrets all differ. ([Stripe](https://docs.stripe.com/events/manage-webhook-endpoints))
- **DO** store processed event IDs and skip repeats. Also dedupe on the object ID plus event type. ([Stripe](https://docs.stripe.com/webhooks))
- **DON'T** depend on event order. Fetch the current object from the API. ([Stripe](https://docs.stripe.com/webhooks))
- **DO** return 2xx fast and do the work from a queue. Stripe retries for up to three days. ([Stripe](https://docs.stripe.com/webhooks))
- **DO** subscribe to the risk events `charge.dispute.created`, `charge.refunded` and `radar.early_fraud_warning.created`. ([Stripe](https://docs.stripe.com/billing/subscriptions/webhooks))
- **DO** build a recovery job that lists events with `delivery_success=false`. Stripe can fail to create an event. ([Stripe](https://docs.stripe.com/events/manage-webhook-endpoints))
- **DON'T** give any key the `webhook_write` permission. It can read all event payloads. ([Stripe](https://docs.stripe.com/events/manage-webhook-endpoints))
- **DO** keep the endpoint healthy. A failing `invoice.created` endpoint delays invoice finalization for up to 72 hours. ([Stripe](https://docs.stripe.com/billing/subscriptions/webhooks))
- **DO** add Stripe's webhook IP allowlist as a second layer. ([Stripe](https://docs.stripe.com/webhooks))
- **DO** commit the "event recorded" row and the business effect in one database transaction. Incident: a return page and a webhook double-credited one payment. `[inference]` ([dev.to](https://dev.to/belazy/the-race-condition-youre-probably-shipping-right-now-with-stripe-webhooks-mj4))
- **DO** test with a forged event and expect a 400. `[search-summary]` ([DEV checklist](https://dev.to/hacksafe/the-vibe-coders-pre-launch-security-checklist-25-checks-for-cursor-lovable-bolt-replit-apps-12i))

### 10. Stripe API keys

- **DON'T** use an unrestricted `sk_` key for new code. **DO** create one restricted key per component. ([Stripe](https://docs.stripe.com/keys))
- **DO** attach an IP access policy to each live key. A stolen key then fails outside your server. ([Stripe](https://support.stripe.com/questions/protecting-against-compromised-api-keys))
- **DON'T** put secret or restricted keys in source code, "even code that stays on your servers". ([Stripe](https://docs.stripe.com/keys-best-practices))
- **DON'T** embed secret keys in desktop or mobile apps. The app holds the publishable key only. ([Stripe](https://docs.stripe.com/keys-best-practices))
- **DO** rotate at once after any exposure, rotate the other keys too, then review the request logs for unknown charges, refunds and payouts. ([Stripe](https://docs.stripe.com/keys-best-practices))
- **DO** expire the old key. Some merchants in the 2026 dump had rotated but left the old key active. ([Security Affairs](https://securityaffairs.com/197504/cyber-crime/50000-stripe-secrets-leaked-in-public-code.html))
- **DON'T** print environment variables in CI logs. Build logs were one source of the leaked keys. ([Security Affairs](https://securityaffairs.com/197504/cyber-crime/50000-stripe-secrets-leaked-in-public-code.html))
- **DO** tag a key as an agent key if an AI agent uses it. Approval rules then apply to payouts, refunds and account changes. ([Stripe](https://docs.stripe.com/keys))
- **DO** protect the Dashboard login with passkeys or SSO. ([Stripe](https://support.stripe.com/questions/protecting-against-compromised-api-keys))
- **DO** build in a sandbox, and update the webhook signing secret at go-live. ([Stripe](https://docs.stripe.com/keys))
- **DON'T** show environment variables on error pages or leave debug modes on in production. ([Stripe](https://support.stripe.com/questions/protecting-against-compromised-api-keys))
- Proposed key split `[inference]`: a web app key (Checkout Sessions, PaymentIntents, SetupIntents, Customers), a worker key for auto-recharge (PaymentIntents write; Customers and PaymentMethods read), and a refund key (Refunds only). No key needs payout or webhook-endpoint write rights.

### 11. Idempotency and double charges

- **DO** send an idempotency key on every money-moving POST. ([Stripe](https://docs.stripe.com/api/idempotent_requests))
- **DO** derive the key from one business action, store it before the call, and send the same key on each retry. ([Stripe developer blog](https://stripe.dev/blog/because-nobody-likes-being-charged-twice))
- **DON'T** make a new key per HTTP retry. Stripe treats such a retry as a new request. ([Stripe developer blog](https://stripe.dev/blog/because-nobody-likes-being-charged-twice))
- **DON'T** use personal data such as an email address as a key. ([Stripe](https://docs.stripe.com/api/idempotent_requests))
- **DO** expect browser back and refresh. Incident: Evergreen charged patrons twice (2024). ([Launchpad](https://bugs.launchpad.net/bugs/2057948))
- **DO** test the key for every pay path. Evergreen's first fix built the key from an empty string and blocked later payments. ([Launchpad](https://bugs.launchpad.net/bugs/2057948))
- **DO** mark a paid request in-flight before the costly call, and return 409 to a retry that arrives mid-flight. ([dev.to](https://dev.to/ritusmoikaushik/metering-a-paid-api-without-overselling-the-credit-ledger-behind-a-solo-saas-3jej))
- **DON'T** refund a charge that has an open dispute. ([Stripe](https://docs.stripe.com/disputes/how-disputes-work))
- **DO** store the `pi_` ID and look it up before a late retry. Stripe can prune a key after 24 hours. `[inference]`
- **DO** read the PaymentIntent state after a 500. The same key returns the saved 500 again. `[inference]`
- **DO** key refunds on your own refund request ID, with a unique index. `[inference]`
- **DO** disable the pay button after the first click, and reuse one PaymentIntent or Checkout Session per order. `[inference]`

### 12. Card testing

- **DO** use Stripe Checkout or the current Payment Element. They include rate limiters and CAPTCHA triggers. ([Stripe](https://docs.stripe.com/disputes/prevention/card-testing))
- **DO** require a login or a validated session before any add-card or payment call. ([Stripe](https://docs.stripe.com/disputes/prevention/card-testing))
- **DO** add a server-checked CAPTCHA on all requests that validate cards or take payments. ([Stripe](https://docs.stripe.com/disputes/prevention/card-testing))
- **DO** limit cards per account, new customers per IP, and repeat purchases of one product. ([Stripe](https://support.stripe.com/questions/how-do-i-prevent-card-testing-attacks))
- **DON'T** rely on one signal such as the IP address. ([Stripe](https://docs.stripe.com/disputes/prevention/card-testing))
- **DO** send risk data: Stripe.js signals, IP address, email, name, billing address. ([Stripe](https://docs.stripe.com/disputes/prevention/card-testing))
- **DO** refund fraudulent payments that got through, to avoid disputes. ([Stripe](https://docs.stripe.com/disputes/prevention/card-testing))
- **DON'T** retry cards that were saved during an attack. A retry repeats the attack. ([Stripe](https://docs.stripe.com/disputes/prevention/card-testing))
- **DO** test a Radar rule in shadow mode or as a review rule before it blocks. ([Stripe](https://docs.stripe.com/radar/rules))
- **DO** watch launch days. One founder read an attack as demand. Alert on a spike in HTTP 402 `generic_decline` errors. ([Cap](https://cap.so/blog/handling-a-stripe-payment-attack); [Stripe](https://docs.stripe.com/disputes/prevention/card-testing))
- **DO** create the Stripe Customer on the server, for a signed-in account only. `[inference]`
- **DO** count declines per account and per IP in your own database, and lock the flow after a few failures. `[inference]`
- **DO** set a minimum top-up above the small amounts that testers prefer. `[inference]`

### 13. Free credits, trials, refunds and disputes

- **DO** detect abuse at sign-up, before the account uses the first token. ([Fortune](https://fortune.com/2026/09/28/ai-unit-economics-token-theft-stripe/))
- **DON'T** rely on an email-uniqueness check. Abusers use more than 100 email variations and several cards. ([Stripe](https://stripe.com/blog/analyzing-first-party-fraud-trends-account-free-trial-and-refund-abuse))
- **DO** cap what one trial account can extract, and add friction only above a risk level. ([Stripe](https://stripe.com/resources/more/free-trial-abuse-tactics-signals-and-prevention))
- **DON'T** block all virtual cards. Many real customers use them. ([Stripe](https://stripe.com/blog/analyzing-first-party-fraud-trends-account-free-trial-and-refund-abuse))
- **DON'T** treat phone verification as a full answer. Numbers are rented by the day, and SMS checks open SMS pumping fraud. Vendor source. ([Castle](https://castle.io/blog/how-bots-and-fraudsters-exploit-free-tiers-in-ai-saas))
- **DO** act on `charge.dispute.created` in the app: restrict the account or submit evidence. ([Stripe](https://docs.stripe.com/billing/subscriptions/webhooks))
- **DO** refund on an early fraud warning when the charge is at or below the dispute fee. **DON'T** auto-refund every warning. ([Stripe](https://docs.stripe.com/disputes/how-disputes-work))
- **DO** keep the dispute rate far below 0.75%. Won disputes count too. ([Stripe](https://docs.stripe.com/disputes/measuring))
- **DO** offer an easy cancel button, clear billing terms, renewal reminders and a flexible refund rule. ([Stripe](https://docs.stripe.com/disputes/monitoring-programs))
- **DO** plan to lose most disputes on digital goods. Founders report "we never won disputes". Personal reports. ([Hacker News](https://hn.svelte.dev/item/48287982))
- **DO** block a customer after a chargeback with Radar rules. Stripe does not share one merchant's abuse evidence across merchants. ([Gingerlime](https://www.gingerlime.com/2026/stripe-seem-friendly-to-friendly-fraud/))
- **DO** freeze the account on a dispute, take back unspent credits, refund only the unspent part of a pack, and record a debt if spent credits exceed the refund. `[inference]`
- **DO** give free credits in steps (sign-up, verified email, first payment), with a hard daily cap on unpaid accounts. `[inference]`
- **DO** dedupe on the card fingerprint across accounts, and normalize emails before the uniqueness check. `[inference]`
- **DO** keep evidence per purchase: IP, device, sign-in history, usage logs and accepted terms. `[inference]`

### 14. Off-session charges and auto-recharge

- **DO** get explicit opt-in for the exact use. The terms must state the agreement, the timing and frequency (Stripe names "unscheduled top-ups") and how you set the amount. Keep a record. ([Stripe](https://docs.stripe.com/payments/save-and-reuse))
- **DO** authenticate when you save the card: `setup_future_usage=off_session`, or a SetupIntent with `usage=off_session`. ([Stripe](https://docs.stripe.com/strong-customer-authentication))
- **DO** create the recharge with `off_session=true` and `confirm=true`. ([Stripe](https://docs.stripe.com/payments/save-and-reuse))
- **DON'T** assume the authentication exemption. The bank can still ask for authentication. ([Stripe](https://docs.stripe.com/strong-customer-authentication))
- **DO** handle `authentication_required`: notify the customer, and confirm the same PaymentIntent when the customer is back. ([Stripe](https://docs.stripe.com/payments/save-and-reuse))
- **DO** read `outcome.advice_code` (`do_not_try_again`, `try_again_later`, `confirm_card_data`). ([Stripe](https://docs.stripe.com/declines/card))
- **DON'T** retry hard declines such as `lost_card`, `stolen_card`, `incorrect_number` or `authentication_required`. ([Stripe](https://docs.stripe.com/billing/revenue-recovery/smart-retries))
- **DO** cap retries. Stripe's maximum is eight, and retry spikes look like card testing. ([Stripe](https://docs.stripe.com/declines/card); [Stripe](https://docs.stripe.com/disputes/prevention/card-testing))
- **DO** confirm that the subscription status is `active` after `invoice.paid`, and revoke access on `canceled` or `unpaid`. ([Stripe](https://docs.stripe.com/billing/subscriptions/webhooks))
- **DO** handle `invoice.payment_action_required`, `invoice.payment_failed` and `invoice.finalization_failed`. ([Stripe](https://docs.stripe.com/billing/subscriptions/webhooks))
- **DO** set your own caps: maximum recharges per day and per month per account, and a stop after one failure until the user acts. `[inference]`
- **DO** turn auto-recharge off on a failed charge, email the user, and stop paid usage at a zero balance. `[inference]`
- **DO** require a fresh sign-in before a user turns on auto-recharge, raises a limit or changes the email. `[inference]`
- **DO** store the consent text version, time, IP and account ID. Email a receipt for each recharge. `[inference]`

### 15. Credit grants and the ledger

- **DON'T** grant from the success redirect alone. Customers do not always reach that page. ([Stripe](https://docs.stripe.com/checkout/fulfillment))
- **DO** write one fulfil function: take the session ID, retrieve the session from the API, check `payment_status`, grant, and record the result for that session. ([Stripe](https://docs.stripe.com/checkout/fulfillment))
- **DO** make the function safe under concurrent calls for one session. ([Stripe](https://docs.stripe.com/checkout/fulfillment))
- **DO** handle `checkout.session.async_payment_succeeded` and `async_payment_failed`. Do not grant while `payment_status` is `unpaid`. ([Stripe](https://docs.stripe.com/checkout/fulfillment))
- **DO** grant subscription credits on `invoice.paid`. ([Stripe](https://docs.stripe.com/billing/subscriptions/webhooks))
- **DO** put a unique index on the grant key, one key per paid object (`invoice:{id}`, `order:{payment intent or session id}`). ([BabySea](https://builder.aws.com/content/3MIpbExwseghv7OjMRzxICt4wqW/how-babysea-built-atomic-credit-settlement-on-stripe-and-postgres))
- **DON'T** use check-then-insert as the guard. Two writers both pass the check. ([dev.to](https://dev.to/belazy/the-race-condition-youre-probably-shipping-right-now-with-stripe-webhooks-mj4))
- **DO** add `CHECK (credits >= 0)`, and spend with one conditional `UPDATE … WHERE credits >= n`. Confirm that one row changed. ([BabySea](https://builder.aws.com/content/3MIpbExwseghv7OjMRzxICt4wqW/how-babysea-built-atomic-credit-settlement-on-stripe-and-postgres))
- **DO** store credits as integers in an append-only ledger, and reconcile ledger sums against balances. ([dev.to](https://dev.to/ritusmoikaushik/metering-a-paid-api-without-overselling-the-credit-ledger-behind-a-solo-saas-3jej))
- **DO** reserve credits before the costly call, settle on success and refund on failure. Sweep abandoned reservations, and deduct again on a late success. ([BabySea](https://builder.aws.com/content/3MIpbExwseghv7OjMRzxICt4wqW/how-babysea-built-atomic-credit-settlement-on-stripe-and-postgres))
- **DON'T** accept negative, zero or oversized amounts. Four of five AI agents built apps that accepted negative quantities. ([SecurityWeek](https://www.securityweek.com/vibe-coding-tested-ai-agents-nail-sqli-but-fail-miserably-on-security-controls/))
- **DO** compute credits on the server from the Stripe Price ID or your own order row. Check `amount_total` and `currency`. Never read the amount from the client. `[inference]`
- **DO** insert the ledger row and update the balance in one transaction. Treat a unique-key violation as "already granted". `[inference]`
- **DO** check `livemode` in production. `[inference]`
- **DO** take credits back with new negative rows keyed by `refund.id` or `dispute.id`. Never edit old rows. `[inference]`
- **DO** reconcile Stripe paid amounts minus refunds against ledger grants each day. `[inference]`

### 16. Prompt injection and agent design

- **DON'T** let one agent session hold untrusted content, a secret and an outbound channel together. Incidents: GitHub MCP, Supabase MCP, Devin. ([Simon Willison](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/); [Meta](https://ai.meta.com/blog/practical-ai-agent-security/))
- **DON'T** rely on a prompt filter, a guardrail model or the system prompt as the security boundary. All 12 tested defenses fell. ([arXiv](https://arxiv.org/abs/2510.09023v1))
- **DO** block network egress from the agent by default, and allow named hosts only. Claude Code CVE-2025-55284 leaked through DNS, not HTTP. ([Embrace The Red](https://embracethered.com/blog/posts/2025/claude-code-exfiltration-via-dns-requests); [NVIDIA](https://developer.nvidia.com/blog/practical-security-guidance-for-sandboxing-agentic-workflows-and-managing-execution-risk))
- **DON'T** give the agent a broad credential. The GitHub MCP agent held a whole account; the Supabase agent held `service_role`. ([Invariant Labs](https://invariantlabs.ai/blog/mcp-github-vulnerability); [General Analysis](https://generalanalysis.com/blog/supabase-mcp-blog))
- **DO** keep real credentials in a proxy outside the sandbox. The proxy validates each request, then attaches the token. ([Anthropic](https://www.anthropic.com/engineering/claude-code-sandboxing))
- **DON'T** put secrets in the agent's environment variables. Devin's were the exfiltration target. ([Embrace The Red](https://embracethered.com/blog/posts/2025/devin-can-leak-your-secrets))
- **DON'T** give the agent a tool that opens ports, starts tunnels or publishes. ([Embrace The Red](https://embracethered.com/blog/posts/2025/devin-ai-kill-chain-exposing-ports))
- **DON'T** share caches, volumes or tokens between a job that reads untrusted input and a job that holds publish credentials. Incident: Clinejection. ([Cloud Security Alliance](https://labs.cloudsecurityalliance.org/research/csa-research-note-clinejection-prompt-injection-cicd-cache-p/))
- **DO** require a fresh human approval for each high-risk action. Do not cache approvals. ([NVIDIA](https://developer.nvidia.com/blog/practical-security-guidance-for-sandboxing-agentic-workflows-and-managing-execution-risk))
- **DON'T** give the agent destructive access to production data. ([Fortune](https://fortune.com/2025/07/23/ai-coding-tool-replit-wiped-database-called-it-a-catastrophic-failure/))
- **DO** split the pipeline in three: a capture worker (internet, no secrets), the agent (snapshot plus the model API through a host proxy; no store token, no general network), and a non-LLM pusher (holds the token, uploads only validated files). `[inference]`
- **DO** check agent output with deterministic code: allowed theme paths only, size limits, and a scan for external script hosts that the source site does not use. `[inference]`
- **DO** push to an unpublished theme. The customer's preview and publish step is the human approval. `[inference]`
- **DO** keep the model API key in the host proxy, outside the sandbox. `[inference]`

### 17. Sandboxing agents and tools

- **DON'T** treat a default Docker container as the boundary for untrusted code. Three runc escapes were disclosed on 2025-11-05. ([oss-security](https://openwall.com/lists/oss-security/2025/11/05/3); [Fly.io](https://fly.io/learn/firecracker-vs-gvisor/))
- **DO** use a Firecracker microVM if `/dev/kvm` is usable, and gVisor if it is not. ([Fly.io](https://fly.io/learn/firecracker-vs-gvisor/); [NVIDIA](https://developer.nvidia.com/blog/practical-security-guidance-for-sandboxing-agentic-workflows-and-managing-execution-risk))
- **DO** give each job its own sandbox and destroy it at the deadline. ([Fly.io](https://fly.io/learn/firecracker-vs-gvisor/))
- **DO** isolate both the filesystem and the network. One without the other fails. ([Anthropic](https://www.anthropic.com/engineering/claude-code-sandboxing))
- **DO** send all sandbox traffic through a host-side proxy with a domain allow-list. ([Anthropic](https://www.anthropic.com/engineering/claude-code-sandboxing))
- **DON'T** put any secret in the sandbox. Generated code can read every variable and file it gets. ([Fly.io](https://fly.io/learn/firecracker-vs-gvisor/))
- **DON'T** mount `docker.sock` into a container, and never use `--privileged`. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html))
- **DO** harden any container you use: non-root user, `--cap-drop all`, `--security-opt=no-new-privileges`, `--read-only` with a `--tmpfs`, default seccomp and AppArmor, and limits on memory, CPU and pids. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html))
- **DO** patch runc and the container runtime fast. AppArmor and SELinux did not stop the 2025 escapes. ([oss-security](https://openwall.com/lists/oss-security/2025/11/05/3))
- **DON'T** run Chromium with `--no-sandbox` on customer URLs. In Playwright set `chromiumSandbox: true`. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Document_and_Media_Rendering_Cheat_Sheet.html))
- **DO** sandbox the whole agent process, not only its shell tool. Hooks, MCP servers and file tools run outside a shell-only sandbox. ([Claude Code docs](https://code.claude.com/docs/en/sandboxing))
- **DO** set a hard wall-clock limit and kill the full process tree when it is reached. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Document_and_Media_Rendering_Cheat_Sheet.html))
- **DO** give the sandbox no route to 127.0.0.1 or to the host's private addresses. `[inference]`
- **DO** mount the job's workspace read-write and nothing else. Never mount the app's `.env`, SSH keys or the token database. `[inference]`
- Ladder for one VPS `[inference]`: minimum is a dedicated Unix user per job, bubblewrap, no secrets and an egress firewall; better is Docker with the gVisor runtime plus the OWASP flags; best is Firecracker.

### 18. SSRF through server fetches and headless browsers

- **DO** block private, loopback, link-local and metadata ranges at the network layer of the browser worker. An in-app deny-list fell to an iframe and a redirect. ([Semgrep](https://semgrep.dev/blog/2020/exploiting-dynamic-rendering-engines-to-take-control-of-web-apps); [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Document_and_Media_Rendering_Cheat_Sheet.html))
- **DON'T** check only the first URL. Check every navigation, redirect, iframe and sub-resource. Incident: PlaywrightCapture CVE-2026-44439. `[search-summary]` ([GitLab advisory](https://advisories.gitlab.com/pypi/playwrightcapture/CVE-2026-44439/))
- **DO** intercept with `browserContext.route()` and set `serviceWorkers: 'block'`. `page.route()` misses some requests. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Document_and_Media_Rendering_Cheat_Sheet.html))
- **DO**, for plain HTTP fetches, resolve once, check the IP and connect to that IP. **DON'T** check and then let the client resolve again (DNS rebinding). ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html))
- **DON'T** follow redirects automatically. Run the same checks on each hop. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html))
- **DO** convert the address to its native form before the range check. IPv4-mapped IPv6, NAT64, hex, octal and dword forms bypass simple checks. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html))
- **DO** block these ranges: `127.0.0.0/8`, `0.0.0.0/8`, `::1/128`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `fc00::/7`, `fe80::/10`, multicast. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html))
- **DON'T** trust the npm `ip` package to classify addresses. CVE-2024-29415 has no fixed version. OWASP names `ip-address` as a safer library. ([GitHub Advisory](https://github.com/advisories/GHSA-2p57-rm9w-gvfp))
- **DON'T** decide on a URL with one parser and fetch with another. Reject URLs with userinfo (`user@host`) and backslashes. Incident: browser-use CVE-2025-47241. ([NVD](https://nvd.nist.gov/vuln/detail/CVE-2025-47241))
- **DO** allow only `http:` and `https:`. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html))
- **DON'T** expose the Chrome DevTools port on a fixed TCP port that a page can reach. ([Semgrep](https://semgrep.dev/blog/2020/exploiting-dynamic-rendering-engines-to-take-control-of-web-apps))
- **DO** run each capture in a fresh worker: non-root, no credentials, a new browser context, and limits on time, CPU, memory and output size. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Document_and_Media_Rendering_Cheat_Sheet.html))
- **DO** turn on IP filtering in the egress proxy, not only its hostname list, and keep the proxy patched. ([GitHub Advisory](https://github.com/advisories/GHSA-qwrf-gfpj-qvj6))
- **DO** bind the Caddy admin API to a permissioned unix socket. ([Caddy](https://caddyserver.com/docs/api))
- **DO** expect SSRF in AI-written fetch features. All five agents in one test built it into link preview. ([SecurityWeek](https://www.securityweek.com/vibe-coding-tested-ai-agents-nail-sqli-but-fail-miserably-on-security-controls/))
- **DO** assume full read. The screenshot and the saved HTML return internal content to the attacker. `[inference]`
- **DO** make the capture worker the only component with general internet access. `[inference]`

### 19. File upload and zip extraction

- **DO** compute the final absolute path of each entry. Reject a path outside the destination, an entry with `..`, and an absolute path. ([Snyk](https://snyk.io/blog/behind-the-disclosure-the-zip-slip-vulnerability))
- **DON'T** trust a library's safe mode alone. Python's `filter="data"` and node-tar's defaults were both bypassed. ([Python](https://mail.python.org/archives/list/security-announce@python.org/thread/MAXIJJCUUMCL7ATZNDVEGGHUMQMUUKLG/); [NVD](https://nvd.nist.gov/vuln/detail/CVE-2026-26960))
- **DON'T** create symlinks or hardlinks from an uploaded archive. Skip those entries. ([Debian](https://security-tracker.debian.org/CVE-2026-24842))
- **DON'T** check a path and then open it. Use an API that resolves under a fixed root. ([Go Blog](https://golang.google.cn/blog/osroot); [NVD](https://nvd.nist.gov/vuln/detail/CVE-2026-24842))
- **DO** reject archives with overlapping entries, and stop extraction at a fixed total size. ([USENIX](https://www.usenix.org/conference/woot19/presentation/fifield))
- **DO** keep the archive library patched and pinned. A node-tar fix introduced a new bug within weeks. ([Debian](https://security-tracker.debian.org/CVE-2026-24842))
- **DO** reject entry names that contain `:` on Windows. Incident: WinRAR CVE-2025-8088. ([ESET](https://www.welivesecurity.com/en/eset-research/update-winrar-tools-now-romcom-and-others-exploiting-zero-day-vulnerability/))
- **DO** extract in a disposable sandbox, as a non-root user with no secrets, with CPU, memory, process and output-size limits. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Document_and_Media_Rendering_Cheat_Sheet.html))
- **DO** accept `.zip` only and extract regular files only. Refuse nested archives. `[inference]`
- **DO** count real bytes as the extractor writes them. Do not trust the sizes in the archive header. `[inference]`
- **DO** set caps for upload size, total uncompressed size, entry count, per-file size, path length and path depth. `[inference]`
- **DO** reject backslashes, drive letters, UNC prefixes, NUL bytes and Windows reserved names, and check for case collisions. `[inference]`
- **DO** strip agent config from uploads: `CLAUDE.md`, `AGENTS.md`, `.claude/`, `.cursor/`, `.mcp.json` and git hooks. `[inference]`
- **DON'T** run `npm install` or build scripts from an upload outside the sandbox. `[inference]`
- **DO** extract onto a size-limited tmpfs or a quota volume. `[inference]`
- **DO** delete uploads and snapshots when the job no longer needs them. Tea's leak was legacy data. `[search-summary]` ([Engadget](https://www.engadget.com/cybersecurity/tea-app-suffers-breach-exposing-thousands-of-user-images-190731414.html))

### 20. Customer credentials held by the app

- **DO** request only the scopes the job needs (theme read and write). ([Shopify](https://shopify.dev/docs/apps/build/security/credentials-and-data/request-only-the-scopes-you-use))
- **DO** use expiring offline tokens. The access token lasts 1 hour. ([Shopify](https://shopify.dev/docs/apps/build/authentication-authorization/access-token-types/offline-access-tokens))
- **DO** encrypt stored tokens with envelope encryption. Keep the key-encryption key away from the database and from the `.env` on the same disk. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html))
- **DON'T** let the agent, the browser worker or the agent's database role read the token store. The Supabase demo leaked an `integration_tokens` table through the agent. ([General Analysis](https://generalanalysis.com/blog/supabase-mcp-blog))
- **DO** release a token only through a broker, for one task, with a short life. ([NVIDIA](https://developer.nvidia.com/blog/practical-security-guidance-for-sandboxing-agentic-workflows-and-managing-execution-risk))
- **DO** delete or revoke a token when the work is done. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html))
- **DON'T** log tokens. **DO** record every token use in the audit log. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html))
- **DO** keep a tested "revoke all" procedure. Drift had to revoke every customer token at once. ([Google Threat Intelligence](https://cloud.google.com/blog/topics/threat-intelligence/data-theft-salesforce-instances-via-salesloft-drift?hl=en))
- **DO** protect the source repo and CI as part of the token store's perimeter. The Drift attackers went from GitHub to AWS to the tokens. ([TechCrunch](https://techcrunch.com/2025/09/08/salesloft-says-drift-customer-data-thefts-linked-to-march-github-account-hack/))
- **DO** review every third-party OAuth app that staff connect to work accounts. Vercel was reached through an employee's AI tool grant. ([The Register](https://www.theregister.com/2026/04/20/vercel_context_ai_security_incident/))
- **DO** make the broker check the job before it releases a token: the job exists, belongs to that store, is ready to push and has not expired. The refresh token never leaves the broker. `[inference]`
- **DO** use one writer with a lock per store for token refresh. Refresh tokens rotate on each use. `[inference]`
- **DO** delete the stored copy of a pasted permanent token (`shpat_`) after the job, and tell the customer to rotate it or uninstall the custom app. `[inference]`
- **DO** push only to an unpublished theme, so a misused token cannot change the live storefront. `[inference]`

### 21. AI spend caps

- **DO** enforce a hard budget in your own code before each model call: per job (turns, tokens, wall-clock) and per account (day, month). ([OWASP](https://genai.owasp.org/llmrisk/llm102025-unbounded-consumption/))
- **DO** set the provider's monthly spend limit below the tier cap, and use a separate workspace with its own limit for production. ([Claude API docs](https://platform.claude.com/docs/en/api/rate-limits))
- **DON'T** rely on a default-workspace spend limit as the only stop. ([Claude API docs](https://platform.claude.com/docs/en/api/rate-limits))
- **DO** treat the spend-cap error (`enforced_spend_limit_reached`) as final for the job. Do not retry it in a loop. ([Claude API docs](https://platform.claude.com/docs/en/api/rate-limits))
- **DO** alert on spend far above the normal rate, and pause automatically. Incident: $180 a month became $82,314 in two days. ([The Register](https://www.theregister.com/2026/03/03/gemini_api_key_82314_dollar_charge/))
- **DON'T** keep the model API key where agent-run code can read it. Stolen keys are resold and used at full quota. ([Sysdig](https://sysdig.com/blog/llmjacking-stolen-cloud-credentials-used-in-new-ai-attack/?web_view=true))
- **DON'T** sell unlimited agent runs for a flat price. One user consumed tens of thousands of dollars on a $200 plan. ([TechCrunch](https://techcrunch.com/2025/07/28/anthropic-unveils-new-rate-limits-to-curb-claude-code-power-users/))
- **DON'T** give every new account the same free credits after only an email check. Midjourney ended free trials after that check failed. ([TechRadar](https://techradar.com/news/midjourney-didnt-flinch-at-fake-trump-images-but-platform-abuse-motivated-free-trial-halt))
- **DO** limit input size (page count, snapshot size, zip size) before the agent starts. ([OWASP](https://genai.owasp.org/llmrisk/llm102025-unbounded-consumption/))
- **DO** limit concurrent and queued jobs per account. ([OWASP](https://genai.owasp.org/llmrisk/llm102025-unbounded-consumption/))
- **DO** send billing alerts to an inbox that someone reads. A developer lost about $300 because alerts went to a rarely checked account. ([Hacker News](https://news.ycombinator.com/item?id=45241001))
- **DO** reserve credits before the job starts, so an account cannot go below zero. `[inference]`
- **DO** add a global kill switch for new model calls, and alerts at 50%, 80% and 100% of the daily budget. `[inference]`
- **DO** use one API key per environment. `[inference]`
- **DO** treat prompt injection as a cost attack too. The per-job cap is the defense, because the agent cannot be trusted to stop itself. `[inference]`

### 22. CSV and formula injection

- **DO** escape each field at export time: wrap it in double quotes, put a single quote in front of the content, and double each inner double quote. ([OWASP](https://community.owasp.org/attacks/CSV_Injection))
- **DO** treat these first characters as dangerous: `=`, `+`, `-`, `@`, tab, carriage return, line feed, and full-width forms such as `＝`. ([OWASP](https://community.owasp.org/attacks/CSV_Injection))
- **DON'T** only strip or check the first character. Handle separators and quotes too, because an attacker can start a new cell inside a value. ([OWASP](https://community.owasp.org/attacks/CSV_Injection))
- **DO** know the limit. No strategy is safe for all spreadsheet apps, and Excel can re-activate a formula after save and re-open. ([OWASP](https://community.owasp.org/attacks/CSV_Injection))
- **DO** escape every column, including column titles and logged request headers. Snipe-IT took a payload through `User-Agent`. `[search-summary]` ([CIRCL](https://cve.circl.lu/cwe/CWE-1236))
- **DON'T** trust the CSV library to escape for you. `[search-summary]` ([USENIX WOOT '25](https://www.usenix.org/sites/default/files/conference/protected-files/woot25_slides_karl.pdf))
- **DO** write your own escape helper and test it. MRBS had an `escape()` function that missed the leading characters. `[search-summary]` ([CIRCL](https://cve.circl.lu/cwe/CWE-1236))
- **DO** write true numbers from typed numeric columns without the prefix, and apply the rule to every text column. `[inference]`
- **DO** offer two exports: "for spreadsheet" (escaped) and "raw" (with a warning). `[inference]`
- Test values `[inference]`: `=1+1`, `+1`, `-1`, `@SUM(1)`, a tab-led value, a value with `";=1+1`, and full-width `＝1+1`.

### 23. npm supply chain

- **DO** commit the lockfile and install with `npm ci` in CI and on the server. ([Snyk](https://snyk.io/articles/npm-security-best-practices-shai-hulud-attack))
- **DO** block install scripts (`ignore-scripts=true`) and allow only the packages that need a build step. Shai-Hulud 2.0 ran from `preinstall`. ([pnpm](https://pnpm.io/blog/2025/12/05/newsroom-npm-supply-chain-security); [Snyk](https://snyk.io/articles/npm-security-best-practices-shai-hulud-attack))
- **DO** set a cooldown before you take new versions: npm 11.10.0 or later `min-release-age` (days), pnpm `minimumReleaseAge` (minutes). The 2025–2026 attacks lasted 2.5 to 12 hours. ([pnpm](https://pnpm.io/blog/2025/12/05/newsroom-npm-supply-chain-security))
- **DON'T** run `npm update` or `npm-check-updates -u` blind. Upgrade through reviewed pull requests. ([Snyk](https://snyk.io/articles/npm-security-best-practices-shai-hulud-attack))
- **DO** lint the lockfile in CI with `lockfile-lint`. A pull request can change `resolved` URLs. ([Snyk](https://snyk.io/articles/npm-security-best-practices-shai-hulud-attack))
- **DO** keep build and CI machines free of long-lived secrets. 59% of the machines hit by Shai-Hulud 2 were CI runners. ([GitGuardian](https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/))
- **DO** cut the number of dependencies. Use built-in `fetch` for simple calls. ([Snyk](https://snyk.io/articles/npm-security-best-practices-shai-hulud-attack))
- **DO** develop in a dev container with `--cap-drop=ALL` and `no-new-privileges`. ([Snyk](https://snyk.io/articles/npm-security-best-practices-shai-hulud-attack))
- **DO** pin GitHub Actions to a full commit SHA, not a tag. Hash-pinned users of `tj-actions/changed-files` were safe. `[search-summary]` ([Semgrep](https://semgrep.dev/blog/2025/popular-GitHub-action-tj-actionschanged-files-is-compromised))
- **DO** treat a machine as fully compromised if a bad version ran on it. Rotate every secret it could reach. Incident: axios, March 2026. `[search-summary]` ([Sophos](https://sophos.com/en-us/blog/axios-npm-package-compromised-to-deploy-malware))
- **DON'T** run `npm install` on the production server. Build elsewhere with `npm ci --ignore-scripts`, then copy the result. `[inference]`
- **DON'T** count on `npm audit` in the first hours of an attack. No advisory exists yet. `[inference]`
- **DO** use passkeys or hardware keys on npm and GitHub accounts. The September 2025 phish asked a maintainer for a "2FA reset". `[inference]`

### 24. VPS hardening

- **DO** use SSH keys only: `PasswordAuthentication no`, `KbdInteractiveAuthentication no`, `PermitRootLogin no`. Confirm key login first. ([Hetzner](https://community.hetzner.com/tutorials/securing-ssh))
- **DO** run a default-deny firewall and open only SSH, 80 and 443. Allow SSH before you enable it. ([Hetzner](https://community.hetzner.com/tutorials/security-ubuntu-settings-firewall-tools))
- **DO** scan your own server from outside after each change. DeepSeek's database was open on two ports and nobody inside saw it. ([Wiz](https://www.wiz.io/blog/wiz-research-uncovers-exposed-deepseek-database-leak))
- **DO** run each service as its own non-root user with systemd sandbox options: `NoNewPrivileges=yes`, `PrivateTmp=yes`, `PrivateDevices=yes`, `ProtectSystem=strict` plus `ReadWritePaths=`. Test after each option. ([Arch Wiki](https://wiki.archlinux.org/title/Systemd/Sandboxing); [Debian Wiki](https://wiki.debian.org/ServiceSandboxing))
- **DO** protect the Caddy admin API with a permissioned unix socket if untrusted code can run on the server. ([Caddy](https://caddyserver.com/docs/api))
- **DO** keep `unattended-upgrades` on. Ubuntu shipped the regreSSHion fix within 24 hours with no admin action. `[search-summary]` ([Ubuntu](https://ubuntu.com/blog/ubuntu-regresshion-security-fix))
- **DON'T** expose PostgreSQL to the internet, and **DON'T** use a weak database password. Incident: 1,500+ servers taken over in 2025. `[search-summary]` ([Wiz](https://www.wiz.io/blog/postgresql-cryptomining))
- **DO** publish Docker database ports as `127.0.0.1:5432:5432`, never `5432:5432`. Docker bypasses ufw. `[search-summary]` ([Docker Docs](https://docs.docker.com/network/packet-filtering-firewalls/))
- **DO** measure a unit with `systemd-analyze security <unit>`. `[search-summary]` ([Linux Journal](https://www.linuxjournal.com/content/systemd-service-strengthening))
- **DO** make the app's database user a plain role, not a superuser. A stolen app password then cannot run shell commands through `COPY ... FROM PROGRAM`. `[inference]`
- **DO** count npm install scripts and AI agents as the "untrusted code" in Caddy's warning. `[inference]`

### 25. Logging and audit

- **DO** log authentication successes and failures, authorization failures, session failures, input validation failures, errors and config changes. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html))
- **DO** log admin actions, privilege changes, access to sensitive data, exports, file uploads and key rotation. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html))
- **DO** log business-logic warnings: out-of-order steps and attempts to exceed limits. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html))
- **DO** record when, where, who and what for each event, with an ID that links related events. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html))
- **DON'T** log session IDs, access tokens, passwords, connection strings, encryption keys, card data or sensitive query values. Log a hash if you must track a session. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html))
- **DO** use structured logs. Remove CR and LF from user input and limit its length. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html))
- **DO** copy logs to read-only media as soon as possible, and use a database account that can only write audit rows. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html))
- **DON'T** leave the log store reachable from the internet. DeepSeek's open log database held API secrets. ([Wiz](https://www.wiz.io/blog/wiz-research-uncovers-exposed-deepseek-database-leak))
- **DO** treat agent transcripts and tool output as logs. A 2026 issue reported secrets in Claude Code tool output with no redaction. ([The Register](https://www.theregister.com/2026/01/28/claude_code_ai_secrets_files/))
- **DO** treat logged values as untrusted when you show or export them. `[search-summary]` ([CIRCL](https://cve.circl.lu/cwe/CWE-1236))
- **DO** block the `Authorization`, `Cookie` and `Set-Cookie` headers and query strings in request loggers. `[inference]`
- **DO** log the Stripe event ID, customer ID, amount and result. Do not log the raw webhook body. `[inference]`
- **DO** send logs off the VPS each minute, with a key that can add data but cannot delete it. An attacker with root can edit any local file. `[inference]`
- Minimum audit events `[inference]`: sign-in success and failure, email change, role change, admin view or edit of another user's data, export, refund, plan change, payment event, credit grant, token use, API key create and revoke, secret rotation.

### 26. Backups

- **DO** keep at least one backup copy off the server, off the volume and outside the hosting account. Incident: PocketOS lost data and backups in one call. ([The Register](https://www.theregister.com/5224442))
- **DON'T** count a provider snapshot as a backup until you know where it is stored and what deletes it. ([The Register](https://www.theregister.com/5224442))
- **DON'T** let the app's or the agent's credentials delete backups. ([The Register](https://www.theregister.com/5224442))
- **DO** restore the backup into a fresh database on a schedule, and automate the test. ([GitLab](https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/))
- **DO** alert on a failed or empty backup through a channel you have tested. GitLab's failure emails never arrived. ([GitLab](https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/))
- **DO** keep the `pg_dump` version equal to the server version. ([GitLab](https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/))
- **DO** enable WAL archiving if a loss of some hours is not acceptable. GitLab lost 6 hours of data. ([GitLab](https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/))
- **DO** time a full restore. GitLab's copy took about 18 hours. ([GitLab](https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/))
- **DO** take a manual snapshot and confirm the host name before risky database work. ([GitLab](https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/))
- **DO** back up the secrets too (encrypted), and keep break-glass credentials in a separate system. ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html))
- Smallest safe design for one VPS `[inference]`: a nightly `pg_dump` plus WAL archiving, sent to object storage at a different provider, written with a key that can add files but cannot delete them.
- **DO** record three numbers per restore drill: the age of the newest restorable data, the restore time, and whether the app ran on the restored data. `[inference]`

### 27. Mistakes AI-built apps make most

- **DON'T** ship a handler without an ownership check. Missing API authorization was among the most common flaws in agent-built apps. ([SecurityWeek](https://www.securityweek.com/vibe-coding-tested-ai-agents-nail-sqli-but-fail-miserably-on-security-controls/))
- **DO** test each protected route three ways: logged out, as the owner, as another user. Incident: an inverted guard let anonymous users in and exposed 18,697 records. ([The Register](https://www.theregister.com/2026/02/27/lovable_app_vulnerabilities))
- **DON'T** make login or permission decisions in the browser. Wiz found a hardcoded password in JavaScript plus a LocalStorage flag. ([Wiz](https://www.wiz.io/blog/common-security-risks-in-vibe-coded-apps))
- **DON'T** put secrets in client code. A scan of 5,600 AI-built apps found more than 400 exposed secrets. ([Escape](https://escape.tech/blog/methodology-how-we-discovered-vulnerabilities-apps-built-with-vibe-coding/))
- **DON'T** store third-party tokens in tables the client can read. ([Matt Palmer](https://mattpalmer.io/posts/CVE-2025-48757/))
- **DON'T** trust client values for prices, credits or payment state. Outsiders could change payment status in Lovable apps. ([Matt Palmer](https://mattpalmer.io/posts/CVE-2025-48757/))
- **DON'T** serve Swagger or API docs in production. Base44's public Swagger pages showed the open auth endpoints. ([Wiz](https://www.wiz.io/blog/critical-vulnerability-base44))
- **DON'T** treat a platform's "scan passed" as proof. Lovable's check tested only whether row-level security was on. ([Matt Palmer](https://mattpalmer.io/posts/CVE-2025-48757/))
- **DON'T** treat a newer model as a control. The secure-code rate stayed near 55% for two years. ([Veracode](https://veracode.com/blog/spring-2026-genai-code-security))
- **DO** state the app's own rules in the build prompt (who owns a row, which values the server sets), then test the result by hand. Detailed prompts help but do not make code production-ready. ([SecurityWeek](https://www.securityweek.com/vibe-coding-tested-ai-agents-nail-sqli-but-fail-miserably-on-security-controls/))
- **DO** ask for the "unrequested" controls by name: CSRF protection, security headers, server-side input validation, and errors with no stack traces. In one vendor scan, 70% of 100 AI-built repos had no CSRF protection. ([VibeWrench](https://dev.to/vibewrench/i-scanned-100-vibe-coded-apps-for-security-i-found-318-vulnerabilities-4dp7))
- **DO** read and understand what the AI writes, with auth, billing and tenant code first. A Hacker News commenter gives this rule after a key leak; the order of priority is this report's. ([Hacker News](https://news.ycombinator.com/item?id=45241001))
- **DON'T** leave an admin password or key in source, a landing page or a seed file. Incident: TeaOnHer. `[search-summary]` ([TechCrunch](https://techcrunch.com/2025/08/06/a-rival-tea-app-for-men-is-leaking-its-users-personal-data-and-drivers-licenses))
- **DO** keep file storage private, and serve files only after an ownership check. Incidents: Tea and TeaOnHer open buckets. `[search-summary]` ([TechCrunch](https://techcrunch.com/2025/08/13/how-we-found-teaonher-spilling-users-drivers-licenses-in-less-than-10-minutes/))
- **DO** buy your own product end to end with a second test account before launch. One builder found a free-trial loophole this way. `[search-summary]` ([Indie Hackers](https://www.indiehackers.com/post/i-vibe-coded-a-saas-heres-every-security-layer-i-shipped-before-touching-prod-b5c6a01e10))
- **DO** set CORS to the app's own origins, and never combine a wildcard origin with credentials. No incident was found for this rule. `[inference]`

## First-hour incident response

Do the steps in this order. Minutes count for step 1.

1. Revoke or rotate the exposed credential at the provider. Attackers use leaked keys within minutes. ([Help Net Security](https://www.helpnetsecurity.com/2024/12/02/revoke-exposed-aws-keys/); [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html))
2. Confirm that the old key is dead and that you revoked the right one. Cline deleted the wrong token; some Stripe merchants left the old key active. ([Simon Willison](https://simonwillison.net/2026/Mar/6/clinejection/); [Security Affairs](https://securityaffairs.com/197504/cyber-crime/50000-stripe-secrets-leaked-in-public-code.html))
3. If a server or laptop may be compromised, use a clean device to rotate every secret that machine could reach: database password, Stripe keys and webhook secrets, AI key, email key, deploy and SSH keys, session secret. ([Sophos](https://sophos.com/en-us/blog/axios-npm-package-compromised-to-deploy-malware); [Stripe](https://docs.stripe.com/keys-best-practices))
4. Stop the loss. Turn on the AI kill switch, pause auto-recharge and new builds, and block the abused route. `[inference]`
5. Save evidence before any cleanup: server logs, the lockfile, npm logs, provider access logs and a timeline. Malware can delete its own files. ([Elastic Security Labs](https://www.elastic.co/security-labs/axios-one-rat-to-rule-them-all))
6. Read the provider logs for use you do not recognize: Stripe request logs for unknown charges, refunds and payouts; AI usage; store API activity. ([Stripe](https://support.stripe.com/questions/protecting-against-compromised-api-keys))
7. Refund fraudulent charges fast, to avoid disputes. ([Stripe](https://docs.stripe.com/disputes/prevention/card-testing))
8. If customer store tokens could be reached, run the "revoke all" procedure and tell the customers. ([Google Threat Intelligence](https://cloud.google.com/blog/topics/threat-intelligence/data-theft-salesforce-instances-via-salesloft-drift?hl=en))
9. Decide if user data was reached. If yes, start the notice. The research did not source the legal deadline; check GDPR Article 33 before you state one. `[inference]`
10. Only then clean up. Do not start with a git history rewrite. Fix the cause before you trust the new key, because the replacement can leak the same way. Rebuild the machine. Write the post-mortem. ([GitHub Docs](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository); [Stripe](https://docs.stripe.com/keys-best-practices))

If the incident is a card testing attack: add a Radar block for the source pattern, lower the risk threshold, request 3DS for high-risk payments, put a CAPTCHA or firewall challenge in front of the payment routes, refund the charges that passed, and do not retry cards saved during the attack. ([Cap](https://cap.so/blog/handling-a-stripe-payment-attack); [Stripe](https://docs.stripe.com/disputes/prevention/card-testing))

Before any incident: write the list of secrets with their rotation steps, and practise one rotation. Without that list, step 1 takes too long. `[inference]`

## Pre-launch security checklist

Each line is a test with an expected result. The rule and its source are in the checklist section named in brackets. Run the outside-in tests from a machine that is not the VPS.

**Outside-in**

- A request with a forged `X-Forwarded-For: 127.0.0.1` logs the real client IP. (Neotoma, 1Panel) [1]
- Every internal and admin path on the public hostname returns 404. No Node, database or debug port answers on the public IP. (Base44, DeepSeek) [2, 24]
- `/.env`, `/.git/config`, `/config.json` and any API docs path return 404. (Unit 42 campaign) [7]
- The built bundle holds no `sk_`, `rk_`, `whsec_` or provider secret prefix. (Escape scan) [7]
- Every API route called with no session returns no data. (Lovable exam app) [27]

**Sign-in and tenants**

- 20 wrong codes for one account, from changing IPs and with no cookies, lock code checks for that account. A new code does not reset the count. (Securitum, AuthQuake) [3]
- "Send code" for one email stops after the hourly cap. A known and an unknown email get the same response. (Trello) [3]
- The session ID changes at sign-in. The cookie has `__Host-`, `Secure`, `HttpOnly` and `SameSite`. (OWASP) [4]
- A cross-origin POST with a valid cookie fails. (Valsorda) [4]
- Tenant A gets 404 for every route called with tenant B's IDs: read, update and delete. The test runs in CI. (McHire, Dell) [5]
- No test, seed or default admin account exists in production. Admin sign-in needs a stronger factor. (McHire) [2]

**Money**

- A forged `payment_intent.succeeded` event gets a 400 and grants nothing. (Stripe) [9]
- The same real event sent twice grants credits once. The return page and the webhook together grant once. (dev.to double credit) [15]
- A negative, zero or changed amount from the client is rejected. Credits come from the server's Price map. (Tenzai) [15]
- Two parallel spends of the last credit: one succeeds. The balance cannot go below zero. (BabySea) [15]
- A double click, a browser back and a worker retry produce one charge and one refund. (Evergreen) [11]
- The live keys are restricted keys with an IP access policy. A call from another network fails. (2026 key dump) [10]
- Add-card and top-up need a signed-in, verified account, and lock after a few declines. (Stripe card testing) [12]
- A dispute event freezes the account and takes back unspent credits. A refund event deducts credits. (Stripe) [13]
- Auto-recharge shows the trigger and the amount, records consent, stops after one failure and respects the daily and monthly caps. (Stripe) [14]
- One full purchase with a second test account works end to end, with no free path. (Indie Hackers) [27]

**Agents, fetches and uploads**

- The agent process cannot read the store token, the Stripe keys, the app `.env` or the model API key. (Supabase MCP, Devin) [16, 20]
- From inside the sandbox and from the browser worker, requests to `127.0.0.1`, the database port, `localhost:2019` and the host's private IP all fail. (Shopify Exchange, Rendertron) [17, 18]
- A test page with a redirect and an iframe to an internal URL yields no internal content in the snapshot. (PlaywrightCapture) [18]
- Test zips are rejected or made safe: a `../` entry, a symlink, a hardlink, an oversized expansion, and a zip with `CLAUDE.md` and a `postinstall` script. (Zip Slip, node-tar) [19]
- A job that passes its token, turn or time cap stops. The account cap stops new jobs. The kill switch works. (Gemini key, OWASP) [21]
- Builds push to an unpublished theme only, and the pusher rejects files outside allowed paths. `[inference]` [16]

**Server, pipeline and recovery**

- SSH refuses passwords and root. The firewall is default-deny. Automatic security updates are on. (regreSSHion) [24]
- Each service runs as its own non-root user. The app's database role is not a superuser and does not own the tables under row-level security. (Wiz PostgreSQL) [24, 5]
- The server installs with `npm ci`, install scripts are blocked, and a release-age cooldown is set. (Shai-Hulud 2.0) [23]
- The developer machine's agent has `Read` deny rules for secret files, the sandbox on, and no production credentials on disk. (PocketOS) [8]
- Logs hold no tokens, cookies, codes or card data, and a copy leaves the VPS. (DeepSeek) [25]
- An admin CSV export of a user whose name is `=1+1` opens as text. (OWASP) [22]
- A backup exists outside the hosting account. Someone restored it into a fresh database this month and wrote down the three drill numbers. (PocketOS, GitLab) [26]
- The list of secrets with rotation steps exists, and one rotation was practised. (Cline) [7]
- Provider spend limits and billing alerts are set, and the alerts go to an inbox that someone reads. (Hacker News $300 case) [21]

## Checks still open

The research could not verify these points. Check each one before you rely on it.

- Whether the VPS exposes `/dev/kvm`. This decides Firecracker or gVisor.
- The exact Caddy syntax for a 404 block on internal prefixes and for a `remote_ip` allow-list.
- Whether Caddy's admin API has default Origin or Host checks.
- Which Node zip library is safe by default. `yauzl`, `extract-zip`, `adm-zip` and `unzipper` were not checked.
- Whether `npm ci` applies `min-release-age` to versions that are already in the lockfile.
- PostgreSQL settings for `listen_addresses`, `pg_hba.conf` and role attributes. The PostgreSQL manual was not read.
- Tenant leakage through a connection pool with row-level security. No source was read.
- Key-management options for one VPS (a remote KMS or a TPM-sealed key).
- The legal breach-notification deadline. Cite GDPR Article 33 or the regulator's guide.
- The date when Shopify rejects non-expiring tokens from public apps. Two Shopify sources differ (1 January 2027 and 1 April 2027).
- Stripe's webhook delivery timeout in seconds, and the current dispute fee.
- IPv6 egress rules for the VPS firewall.
- Practitioner advice from Reddit. The research tool could not reach it.

# Internal data: real build costs and what the codebases already have

Sources:
- `shopify_works/.factory/usage.jsonl`: the desktop app's usage log, 1,351 lines, sessions saved with per-model tokens;
- `engine/src/models.ts`: the API rates, verified 2026-10-14;
- a read-only review of both codebases, 2026-11-19.

## Takeaway

- Real desktop builds cost **about $11–16 (small site), about $34 (medium) and about $76 (large)** in Claude API terms.
- They ran on the owner's own Claude plan, mostly on Opus 5.5.
- **Cache reads are 45–60% of every build's cost.** Cache reads cost $0.20/MTok on both Opus 5.5 and Sonnet 5.5. So moving pages from Opus to Sonnet saves much less than the price cards suggest: about 20–25%, not 50%.
- The bigger savings are in the engine fixes from `docs/STUCK-BUILDS-PLAN.md` step 3:
  - no personal MCP tools in builds: about 69K tokens on every turn;
  - waiting inside one tool call instead of 33 wake-ups at about 400K tokens each;
  - fewer parallel helpers re-reading big contexts.

## Rates used (per million tokens, `engine/src/models.ts`)

| Model | Input | Output | Cache read | Cache write (5 min) |
|---|---|---|---|---|
| Opus 5.5 | $4 | $20 | $0.20 | $5 |
| Sonnet 5.5 | $2 | $10 | $0.20 | $2.50 |
| Haiku 5.5 | $0.10 | $0.50 | $0.01 | $0.125 |

Older models in the log: Sonnet 5 is the same as Sonnet 5.5. Haiku 4.5 is $1 / $5 / $0.10 / $1.25.

## Real builds (desktop app, Claude Code on the owner's plan)

Token sums per build, from usage.jsonl, priced at the rates above. Some "builds" include later fix or check rounds.

| Build | Size | Opus 5.5 out / cache read / cache write | Sonnet out / cache read / cache write | API cost |
|---|---|---|---|---|
| ECO ELI | small | 0.11M / 30.8M / 0.50M | — | ~$11 |
| eco ELI | small | 0.14M / 19.2M / 1.25M | Sonnet 5 0.05M / 4.5M / 0.32M (+ Haiku 4.5 ~$0.4) | ~$15 |
| ECo eli | small | 0.13M / 29.5M / 0.97M | 0.04M / 7.2M / 0.49M | ~$16 |
| Fire Breath Media | medium | 0.49M / 73.4M / 1.75M | 0.01M / 1.9M / 0.11M | ~$34 |
| Find a spring | large: 16 page types, 28 extra pages, 2,418 records, 67 routes | 0.86M / 180.8M / 2.83M | 0.13M / 20.3M / 1.19M | ~$76 (Claude Code's own counter said $75.06) |
| eco eli (all later runs together) | small, many runs | 0.93M / 196.4M / 3.91M | 0.14M / 16.9M / 1.11M | ~$85 for several runs |

**Find a spring breakdown:**
- cache reads ≈ $40;
- cache writes ≈ $17;
- output ≈ $18.5.

If Claude Code wrote 1-hour caches ($8/MTok on Opus), the cost rises to about $84.

**Same build with every page on Sonnet 5.5:** about $60. Cache reads stay about $40.

## The owner's Claude plan during Find a spring

- The 5-hour window peaked at 27% used.
- The weekly allowance went from 12% to 16%, so 4 points for one large build. That is about $76 of API-equivalent usage.
- Which Claude plan the account is on was not recorded. Rough reading: a large build fits a Max-class plan comfortably. A Pro plan (smaller allowance) would likely hit its 5-hour window on a large site. This is an inference.

## Web version (we pay the AI)

- Hosted builds bill credits at the AI cost × markup 2. The default **Budget per build is $10**, and it caps one build.
- From the numbers above, $10 will not finish a real build:
  - small sites need about $20–35 of credits;
  - large ones $120–160 at today's efficiency.
- No real hosted build has been measured yet. ThemeBot Engine has no personal MCP tools and uses its own prompts, so it may cost less than the desktop runs.

## Codebase facts (read-only review, 2026-11-19)

**Vibeport already has:**
- Email-code sign-in with Resend (login@getvibeport.com).
- Device seats with 5-minute heartbeats, a 15-minute active window and `SEATS_FULL`.
- Rotating refresh tokens that catch a copied sign-in.
- Ed25519 15-minute passes, with the public key built into the app.
- A minimum-version gate (426 `UPDATE_REQUIRED`).
- Electron fuses, checked at pack time.
- contextIsolation and sandbox.
- The recipe served per step from the server.
- An admin API (curl + ADMIN_TOKEN).
- electron-updater wiring, but no hosted feed.

**Vibeport is missing:**
- Code signing (no Windows or Mac certificate).
- A download page.
- A self-serve trial.
- A desktop-specific entitlement. **Gap:** a free web sign-up (or a credit-pack purchase) creates an active `plan:'web'` account, and desktop sign-in only checks that the account is active and not past its end date, never the plan. So any web account can get desktop passes today.
- A payment provider: the webhooks were built for Lemon Squeezy, which takes no new sign-ups and shuts down 2027-03-31.
- Privacy and Terms pages.
- Installers rebuilt with the Vibeport name and the api.getvibeport.com address.

**Manahouse (Python FastAPI + MongoDB + React) has reusable designs:**
- Stripe Checkout with a hardened webhook (signature check, event inbox for idempotency, re-reading the paid session before granting, `reconcile()`).
- An access state machine: active / trial / paused / prospect / lapsed, with HTTP 402 when blocked.
- Invite codes that give a 14-day trial with an AI cap.
- Google OAuth with PKCE.
- TOTP two-step login for staff.
- A device session list with "sign out others".
- An admin console: businesses, people, payments, requests.

It is test mode only, with no Stripe Customer Portal. The code would need re-writing in TypeScript, not copying. The Manahouse email-code sign-up was itself ported from Vibeport.

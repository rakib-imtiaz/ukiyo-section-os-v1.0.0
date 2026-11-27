# Manasites Desktop: pricing by users (2026-11-27)

**Decided by the owner today:** price the desktop app by **users** (one user = one computer signed in at a
time), keep seats, and show **no site count**. This report checks the price levels against the market and
proposes the launch deal. Prices still need the owner's and Patrick's approval.

Builds on `_deliverables/2026-11-25_monetization-research/REPORT.md` (AI tools, Claude rules, human prices).
Marks: [A] read on the vendor's own page on 2026-11-27, [B] third-party or search summary.

---

## 1. Answer in short

- **Keep Solo $79, Studio $199, Agency $499.** These are the same price points that Shopify agencies already
  pay for Shogun, Replo, Instant, PageFly and Fudge.
- **Add extra users** to Studio and Agency, so an agency with 4 to 9 people doesn't have to jump from 3 users to 10.
- **Tiers differ by users and by agency features**, not by sites.
- **Launch deal:** a founding price of 40% off for the first 25 agencies, locked while they stay subscribed,
  plus a 30-day money-back guarantee. Avoid lifetime deals.
- **Before real money:** a separate Stripe account for Manasites. Today the payment page and the card
  statement would say "Ukiyo Productions".

---

## 2. What the market charges

### 2.1 Shopify tools that agencies already buy

| Tool | Unit | Prices a month | Yearly | Source |
|---|---|---|---|---|
| Replo | Flat, unlimited team | $99 / $499 / custom | 17% off | replo.app/pricing [A] |
| Shogun | Per store | $39 / $199 / $499 | ~20% off | getshogun.com/pricing [A] |
| GemPages | Per store | $29 / $59 / $199 | closed to new | gempages.net/pricing [A] |
| PageFly | Per store | $24 to $999 | 2 months free | pagefly.io/pages/pricing [A] |
| Instant | Flat | $31 / $79 / $199 | 20% off | instant.so/pricing [A] |
| Fudge (AI theme code) | Credits | $79 / $189 / $349 / $700 | 20% off | fudge.ai/pricing [A] |
| Builder.io (Figma to code) | Per user | $24 / $40 per user | not shown | builder.io/pricing [A] |
| Lovable Converter | Workspace | free beta; $29 / $99 planned | — | lovableconverter.com/pricing [A] |

- **The common price points are $79, $99, $199 and $499.** Our draft sits on the same points.
- **The Shopify tools mostly charge per store or as a flat plan, not per person.** Per-user pricing
  appears in design-to-code tools (Builder.io) and in developer tools.
- **Tiers differ by usage, support level and onboarding.** Roles and SSO appear only in team and enterprise tiers.
- **Agency and partner terms are behind "contact us"** (Replo, Instant, Shogun, GemPages). No public numbers.
- **Closest direct competitor: Lovable Converter.** It's a paste-code tool, free in beta, with $29 and $99
  plans "coming soon". It sets a low price anchor for "conversion tool", so our page must show what we do
  that it doesn't: a full editable theme, the match score, fix rounds.

### 2.2 Per-user prices when the customer brings the AI

| Tool | Individual | Team, per user | Source |
|---|---|---|---|
| Zed | $0 (own keys) / $10 | $30 | zed.dev/pricing [A] |
| Warp | $20 | $50 | warp.dev/pricing [A] |
| Cursor | from $8 | $30+ | cursor.com/pricing [A] |
| Figma (full seat) | $16 | $55 | figma.com/pricing [A] |
| Webflow (full seat) | — | $39 to $45 | help.webflow.com [B] |
| Sketch | — | $12 to $44 | sketch.com/pricing [A] |

- **General tools that only add a workflow sell for $10 to $50 per user.**
- **Our draft per user:** Solo $79, Studio $66, Agency $50. That's above the general tools but in line
  with the Shopify tools above. We deliver a finished result (a theme), not access to AI.
- **Typical yearly discount: 15% to 20%.** Our 20% is in line.
- **Adobe's rule matches ours:** one person may install on several computers but use one at a time.

### 2.3 What the customer pays in total

| Cost per builder, a month | Amount | Source |
|---|---|---|
| Manasites (Studio, per user) | $66 | our draft |
| Claude Max (needed for regular builds) | $100 to $200 | claude.com/pricing [A] |
| **Total** | **about $170 to $270** | |

### 2.4 What one job is worth to them

| Work | Price to the client | Source |
|---|---|---|
| Customise an existing theme | $1,000 to $5,000 | cleancommit.io [A] |
| Custom theme | $5,000 to $20,000+ | cleancommit.io [A] |
| Fiverr "Lovable to Shopify" | $50 to $600 | fiverr.com [B] |
| Shopify developer, US / South Asia | $150+ / $40–80 an hour (senior) | cleancommit.io [A] |

- **One client job a month pays for a whole Studio plan many times over.** The data gives no reason to go below $79.
- **Agency size:** no Shopify survey found. Clutch lists most small agencies at 2 to 9 people [B]. So many
  agencies fit between Studio (3) and Agency (10). That's why extra users matter.

---

## 3. Recommended plans

| Plan | A month | A year (20% off) | Users | Extra user |
|---|---|---|---|---|
| Solo | $79 | $756 | 1 | — (move to Studio) |
| Studio | $199 | $1,908 | 3 | $59 a month |
| Agency | $499 | $4,788 | 10 | $45 a month |

- **Studio with extra users:** 4 users = $258, 5 = $317, 7 = $435. From 8 users, Agency is cheaper. The step up is natural.
- **No site count anywhere.** The page says: "One user = one computer signed in at a time. Uses your own AI
  engine account." (done on this PC, not live).
- **Don't say "unlimited".** Anthropic's rules don't let us offer Claude's limits as part of our product.
  Showing no count is enough.

### What each plan adds (honest list)

| Plan | Adds | Built today? |
|---|---|---|
| Solo | Every build feature: build, match score, fix rounds, rebuilds | ✅ |
| Studio | One bill for the team; the owner sees and signs out each user's computer | ⚠️ seats ✅, account page to build |
| Agency | Your logo on client match reports; priority support; onboarding call | ❌ logo to build; support is people |

The page must not list a feature until it exists.

### Extra users need a small code change

Today the Cloud gives a fixed seat count per Stripe price. Extra users need a quantity on the
subscription (seats = base + extra). About half a day with tests.

---

## 4. Launch deal

| Part | Proposal | Why |
|---|---|---|
| Founding price | 40% off for the first 25 agencies, locked while they stay subscribed (Studio $119, Agency $299) | Common pattern: 30–50% off, kept while active [B] |
| Money-back | 30 days on the first payment | Canopy and PageFly do 30 days [B][A]; costs us little, because the AI is on their account |
| Free trial | Later: 7 days, 1 user, 1 site (plan `desktop_trial`, not built) | Trials in this market are 5–14 days [A] |
| Partner referral | 20% of what a referred agency pays, for 12 months | Framer up to 50%, Webflow 10–50% [A][B] |
| Patrick's agency | Free Studio while he is the launch partner | He tests it and sells it first |
| Lifetime deal | No | Founders report support cost with no repeat income [B] |

---

## 5. Stripe: what was found and what's next

**Found (test mode, read only):** products "Vibeport Desktop Solo" ($79 a month) and "Vibeport Desktop
Studio" ($199 a month), created 2026-11-24. Monthly prices only. The other products belong to Manahouse.

⚠️ **The Stripe account is Manahouse's.** Legal name Mana House LLC, public name "Ukiyo Productions",
card statement "UKIYO PRODUCTIONS", website ukiyoprod.com. A Manasites buyer would see that name on the
payment page and on their card statement, which leads to disputes. Before real money: a separate Stripe
account (Stripe allows several accounts under one login) with the name Manasites, statement "MANASITES"
and website manasites.com. Test mode on the current account is fine for testing the flow.

**Steps after the owner picks the prices:**

1. **Claude, Stripe test mode:** rename the two products to Manasites; add the yearly prices, the Agency
   product and the extra-user prices; send the price ids to the local Cloud config.
2. **Owner:** put the Stripe test secret key in `%USERPROFILE%\.vibeport\secrets.env` as
   `STRIPE_SECRET_KEY=sk_test_…`. Claude doesn't handle secret keys.
3. **Claude:** the extra-user code change, then a local test purchase with Stripe's test card.
4. **Owner + Patrick:** the separate Manasites Stripe account before live mode.

---

## 6. Decisions

- [ ] **D1. Plan prices:** A. $79 / $199 / $499 with extra users $59 and $45 *(suggested)* · B. one price per user ($69, min 2) · C. other
- [ ] **D2. Yearly discount:** A. 20% (as on the page now) *(suggested)* · B. 2 months free (17%)
- [ ] **D3. Founding deal:** A. 40% off, first 25 agencies, locked while subscribed *(suggested)* · B. 30% off · C. none
- [ ] **D4. Money-back:** A. 30 days on the first payment *(suggested)* · B. 14 days · C. none
- [ ] **D5. Free trial:** A. later, after launch *(suggested)* · B. at launch (needs the trial plan built first)
- [ ] **D6. Partner referral:** A. 20% for 12 months *(suggested)* · B. 10% · C. none
- [x] **D7. Stripe account:** B. keep the shared account. **Decided by the owner 2026-11-27:** Manasites is a Ukiyo Productions brand. Follow-ups: card statement text `MANASITES` per product, a "processed by Ukiyo Productions" line on the page, Manasites added to the account's business description

---

## Sources

Shopify tools: replo.app/pricing, getshogun.com/pricing, gempages.net/pricing, pagefly.io/pages/pricing,
instant.so/pricing, fudge.ai/pricing, builder.io/pricing, animaapp.com/pricing, lovableconverter.com/pricing [A];
toolradar.com (Locofy) [B]. Per-user tools: claude.com/pricing, cursor.com/pricing, devin.ai/pricing,
zed.dev/pricing, warp.dev/pricing, figma.com/pricing, framer.com/pricing, sketch.com/pricing,
adobe.com/creativecloud/business/teams/plans.html [A]; help.webflow.com, JetBrains and Autodesk via search [B].
Agency rates and deals: cleancommit.io/blog/shopify-experts-costs, framer.com/agencies [A]; fiverr.com gigs,
clutch.co, webflow.com/blog/webflow-foundations, founder posts on Indie Hackers and others [B].

**Not verified:** agency/partner commission terms of Replo, GemPages, Shogun, PageFly; Webflow prices after
its Nov 2026 change; Shopify agency team sizes (no survey found; check Shopify Partner Directory profiles).

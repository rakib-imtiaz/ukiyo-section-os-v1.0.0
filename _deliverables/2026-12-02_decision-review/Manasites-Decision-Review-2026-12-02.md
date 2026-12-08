# Manasites: review of the open decisions

Date: 2026-12-02. Review only. I changed no code and no doc. I ran no build, no paid AI call and no git command. I did not touch the server.

What I read:

- The `DECISIONS` list in `_deliverables/2026-12-02_patrick-update/source/visual_report.py` (cards D1 to D14).
- The price evidence (2026-12-02), the plan after the tests and the test results (2026-12-01), and the `TODO.md` lines of 2026-12-02.
- The check code and the build code: `qa-visual.mjs`, `section-compare.mjs`, `qa-shared.mjs`, `interaction-verify.mjs`, `convergence.ts`, `fix-steps.ts`, `accepted-issues.ts`, `qa.ts`, `theme-sync.ts`, and the recipe files.
- The saved T7 check files, to replay one result.
- Six web pages, for Shopify rules and font facts (appendix B).

Marks: **[M]** measured, in a source file. **[R]** replayed by me from saved data. **[E]** my estimate. **[W]** read on the web today.

Words: **check** = the free compare of the theme with the website. **Finder** = the part of the check that splits a page into bands. **Pixel check** = the picture compare of each pair of bands. **Fix round**, **kind of page**, **band**: as in the other reports.

Note: the check files changed while I read (`interaction-verify.mjs`, `qa-shared.mjs`, `fix-steps.ts`, 02:16 to 02:20 local time). I describe the state I saw.

---

## 0. Short answer

1. **Patrick's cards: I agree with 9 and change 5** (D4, D6, D9, D11, D12).
2. **D12 is the default that can cost real work.** A Shopify App Store app must take every app charge through Shopify's own billing, and a public app needs an exemption from Shopify to create or write theme files [W]. The Stripe checkout of D1 does not fit the first rule. Ask Shopify before you apply.
3. **D4: show the prices now, sell later.** The three paid builds can change the AI limits and the guarantee. They cannot change the price points: AI is 2% to 6% of the price.
4. **"Passed" needs a second rule.** With the presence and text scores of the M1 theme and a perfect click score, a build scores 95.1% and passes. That theme shows one fixed product on every product page [R].
5. **D9 and I7: change the page instructions first.** No recipe file says that a product template must read the product's own data [M]. And at these prices a cheaper page model adds about 1 margin point. One more refund in 100 orders removes that gain [E].
6. **I1: turn the new finder on, but the evidence is weaker than the reports say.** On 3d furniture the old finder with repair A4 gives 8 findings and 99.0% [R]. The new finder gives 8 findings and 98.0% [M]. The gain "15 to 8" belongs to A4, which is live already.
7. **I1: the version number does nothing yet.** No server code reads `SCORING_VERSION` [M]. Without that, keep-best and the "regressed" rule compare old scores with new scores.
8. **I5: the premise is not in the code.** The code stores "It's fine" marks without the percent [M]. No migration is necessary.
9. **I8 before I6.** The saved React side (A5) is the base of the keep-or-roll-back rule (B4) and the largest time saving: checks were 60 of 85 minutes of T7 [M].

---

## 1. Part 1: Patrick's cards

| Card | Suggested default | Verdict |
|---|---|---|
| D1 | A price per site, plus packs | Agree |
| D2 | $99 / $199 / $349 | Agree; test the premium set too |
| D3 | Three key builds, $47 | Agree, with two conditions |
| D4 | Prices after builds and checkout | Change: show now, sell later |
| D5 | Guarantee hidden until 8 of 10 | Agree; add a pass rule |
| D6 | $3 of free credit | Change: a limit by scope |
| D7 | Limits $8 / $15 / $25, $350 a month | Agree; raise the provider limit too |
| D8 | No charge for removed rounds | Agree |
| D9 | One fix round on the test build | Change: instructions first |
| D10 | Desktop update after the tests | Agree; one release |
| D11 | $15 per extra kind, up to 40 | Change: a quote above 20 for now |
| D12 | Apply for the app listing | Change: ask Shopify first |
| D13 | Keep the current design | Agree |
| D14 | A support email | Agree |

### D1. How customers pay: agree

- Credits at "AI cost × 2" keep 13% on a Medium build and lose 11% with the guarantee. A price per site keeps 84% to 91% [E, price evidence 5.2 and 5.3].
- Decide D12 before the checkout is built. If Manasites goes on the Shopify App Store, the Stripe checkout does not fit Shopify's billing rule (see D12).

### D2. The three prices: agree, as the launch set. Two notes

- **Margin does not decide between the sets. Money per sale does.** Kept per sold site at median cost [E, formula of the price evidence]:

| Set | Small | Medium | Large |
|---|---|---|---|
| $99 / $199 / $349 | $75 | $159 | $285 |
| $149 / $299 / $499 | $118 | $245 | $414 |
| $49 / $99 / $179 | $32 | $72 | $138 |

- The premium set earns more unless it loses more than 37% / 35% / 31% of the buyers (Small / Medium / Large). The entry set must sell 2.4 / 2.2 / 2.1 times as many sites.
- No source says how buyers react. A one-time price can go up later, and no past buyer is hurt. So start at $99 / $199 / $349, and show **both** sets in price test V11, not only the default.
- **The weak point is the line between Small and Medium.** 5 kinds of page cost $99 and 6 kinds cost $199. The only store in the data, Hearth and Wick, has 6 kinds (home, shop, product, about, FAQ, contact) [M]. Its AI cost is $1.75 to $2.11, below the model's Small median of $2.33.
- If most real small stores have 6 to 8 kinds, "from $99" fits few buyers. Free test V3 (count kinds on 10 to 20 real sites) must set the lines before the prices go public.

### D3. Validation budget: agree with the three key builds ($47). Two conditions

- The larger set ($64) adds little now. V4 is done ($0.63). V9 cannot run, because M1 failed. The free re-check V1 answers most of V6. Only V8 (a big catalog, $5) is lost; D11 covers it with a lower quote line.
- **Condition 1: freeze the check first.** Decide I1 and pass tests F1 and F2 before these builds. If not, $47 measures a check that changes some days later. Keep the draft themes, so a later check can score them again for free.
- **Condition 2: at least 3 of the 5 new sites must come from outside.** Test sites 2, 3 and 4 are our own. They use the same stack as Hearth and Wick: Vite, React 18, Tailwind 3, react-router, Google Fonts links [M, `_qa/e2e-sites/README.md`]. The faults so far came from other shapes: hash routes lost 9 of 10 pages of 3d furniture on 2026-11-29 [M], and that site holds its own font files [M]. Take the sites from the list that V3 makes.
- Know the limit of the result: 4 passes of 5 fit a real pass rate from 28% to 99%. 8 of 10 fit 44% to 97% [E, exact binomial interval].

### D4. When prices go on the website: change to "show now, sell later"

- What each test can change [M, price evidence section 7]: V5 and V7 change an AI limit, V10 changes the guarantee, V3 changes the tier lines, V11 changes the price level.
- The paid builds cannot move the price points. If the AI cost doubles, the margin falls 3 points at median cost and 7 to 8 points in the high case [E]. The prices stay.
- Only V3 and V11 can change the public numbers. Both are free. V11 needs prices that people can see.
- **Better:** run V3 (hours). Then show the three prices with no guarantee line, and a button that starts the free trial or joins the list. Open the checkout after V5, V7, V10 and the per-site charge.
- Risk: none in money. No sale is possible before the checkout exists. A changed price hurts nobody before the first sale.
- The suggested default delays the only demand signal by the 3 to 5 days of checkout work plus the builds, and gains no information for it.

### D5. The guarantee: agree. Add one rule

- One build has a valid pass [M]. Hidden is correct.
- **Add: "passed" = 92% or more, and no blocking finding.** M1 scored 90.5% with one fixed product on every product page. The Sonnet build without that fault scored 90.7% [M]. With M1's presence (95.5%) and text (91.3%) and a perfect click score, the result is 95.1%: a pass [R].
- Blocking findings, as a start: a page of the site is missing; two pages of one template show the same main content; the add-to-cart control is missing on the product template.
- This rule also decides who pays after D1 ("charge on pass"). So Patrick must see it.
- Count the 10 builds on one check version only, and on sites from outside (D3).

### D6. Free credit for new accounts: change the form, keep the aim

- The aim is right: a free plan and a first page, about $1.50 of AI.
- A dollar amount is the wrong tool. $3 of credits is $1.50 of AI [M]. M1 built a whole 6-kind site for $0.63 of AI [M], which is $1.26 of credits. If pages move to the cheaper model, $3 pays two whole small sites.
- After D1, a customer of one site never sees credits.
- **Better:** the free trial is a scope. It gives the plan and the home page as a preview link. AI limit $1.50. Once per person. No theme download before payment.
- Cost per trial: $0.85 to $1.23 [M: core steps $0.60, home page $0.25 in T6 and $0.63 in T7]. The margin model uses $1.00.

### D7. Spending limits: agree

- Add one line: the AI provider's own limit is $200 a month today [M]. A service limit of $350 is not real until the provider limit is above it. Set an alert at 70%.

### D8. Work the app throws away: agree

- After D1 the customer pays the size price, not the meter. Then this rule matters for paid extra fix rounds and for accounts that still pay by credits.
- Check the amount: $0.71 + $1.20 of AI over-count on the two test builds is $3.82 of credits [R]. With the Eco Eli build ($0.32 of AI) it is $4.46. Confirm that Eco Eli was an owner build with no credits.

### D9. Follow-up test of the cheaper page model: change

- **Better:** change the page instructions first (free). Then run the page test again (at most $1.00). Run a fix round on that new build only if it is still short.
- Why: the main fault has a known cause. The page instructions say "schema settings for every visible string" and "seeded with the React data". No recipe file says that a product template must read the product's own data [M, `cloud/recipe/steps/page.md`, `inventory.md`]. One line of instructions costs $0 per build. A fix round costs $0.12 to $0.66 per build [M].
- A pass of the suggested test proves little. The score hardly sees this fault (90.5% against 90.7%).
- By the recipe, the theme setup step builds the footer, and that step ran on the standard model in M1 [M]. So the missing sign-up form is probably not a fault of the cheaper model. I did not open the M1 theme files.
- Low priority. The sum "cheap pages + one fix round" is at most $1.23 against $1.75 to $2.11 [M, E]. But at $99 / $199 / $349 that is about 1 margin point [E]. The saving per sold site is $0.84 / $1.89 / $3.36. One more refund in 100 orders costs $1.03 / $2.06 / $3.62 per order [E].
- Details: I7.

### D10. Desktop app update: agree

- Make one release, after I1 is settled. Then desktop scores change one time, not two.

### D11. Sites above 20 kinds of page: change to "a quote above 20, for now"

- The largest build that finished at today's recipe has 10 kinds (T7) [M]. A 14-kind site finished only at the old recipe. The 17-page attempt stopped at its budget with 0 pages done [M].
- At 40 kinds the price is $649 and the AI limit is $55. The AI is not the risk. The risk is a build that cannot finish or pass, and a check of 47 to 73 minutes, up to 5 times [E, from 13 to 20 minutes for 11 pages].
- **Better:** quote by hand above 20 kinds until one build above 20 kinds passes. Use "$349 + $15 per extra kind" as the guide price. The $15 is fine: an extra kind costs us $0.43 to $0.76 [E].
- The product line of 50 is 5 times the largest catalog tested (10 products) [M]. Use 25 until test V8 runs.

### D12. Public Shopify app listing: change to "ask Shopify first, do not apply yet"

- **Billing rule [W]:** "Your app must use Shopify App Pricing or the Shopify Billing API for any app charges" (requirement 1.2.1). Apps with off-platform billing cannot be on the App Store (1.2). The checkout of D1 uses Stripe. That is 3 to 5 days of work that an App Store app cannot use.
- **Theme rule [W]:** to create a theme, "the user needs write_themes and an exemption from Shopify". Requirement 5.1.1 tells apps that change a theme to use theme app extensions. Shopify gives the exemption case by case. Developers report refusals (forum posts, not policy).
- **The card's reason is weaker than it reads.** The store connection is optional since 2026-11-28; "Download zip" is the default [M, `TODO.md`]. The hardest step blocks no sale.
- The fee is not the problem: Shopify takes 2.9% and no share of the first $1,000,000 [W, search result]. On $199 that is $5.77, against $7.27 at Stripe [E].
- The work is not in the plan of 9 to 15 developer-days.
- **Better:** this week, send Shopify the exemption request and ask Partner Support two questions. Can a public app create an unpublished theme? Can the app be a free connector while the customer pays on manasites.com? Decide with the answers, and with the share of first buyers who connect a store.

### D13. New app and landing page design: agree (keep the current design)

- A redesign changes no number in this review, and 9 to 15 developer-days of check, checkout and test work are ahead.

### D14. A support email: agree

- Stripe receipts, disputes ($15 each) and the refund rule of D5 need it too. Count support minutes per sold site from the first sale; no margin holds them.

### Not on the cards, but Patrick must see it

- **The pass rule** (D5): it decides who pays.
- **The font line** (I4): one sentence in the Terms and one line in the build report.
- **Customer pages on a cheaper model:** the rule "the standard model builds every page" stays until M1 and M1b pass, the pixel check runs, and a person has looked at the pages. The update does not ask this. Keep it that way.

---

## 2. Part 2: the developer's decisions

| Item | Best option | Who decides |
|---|---|---|
| I1 | On, after two free controls | Developer |
| I2 | A report line only | Developer; the score is Patrick's |
| I3 | Every check, desktop width | Developer |
| I4 | Font picker, plus files in the theme | Developer; the font line is Patrick's |
| I5 | Normalise when keys are compared | Developer |
| I6 | Option a, one check per round | Developer |
| I7 | Instructions first, then M1 again | Developer; the spend is Patrick's (D9) |
| I8 | Now | Developer |

### I1. New finder on for every web build

**Best: turn it on, but run two free controls first (hours, $0). And make the server use the version number.**

What the evidence shows:

- **3d furniture [R].** The saved check-2 theme has 98 of 106 sections. With `/journal` open, as at check 3, the old finder gives 99 of 106 = 93.4% and 15 findings (7 text, 7 missing, 1 extra). Both numbers equal the "before" of test F4.
- Repair A4 takes `/journal` out of the check. That removes 7 findings and leaves 98 of 99 sections. So the **old finder with A4 gives 8 findings and 99.0%**.
- The "after" of F4, **new finder with A4, is 8 findings and 98.0%** [M].
- So on this site the gain "15 to 8" is the gain of A4. A4 is live since 2026-12-02 [M]. The new finder shows no gain of its own there.
- **Hearth and Wick.** The sources disagree. `TODO.md` and the update for Patrick say 5 skipped pages are now read. The code says the `/shop?cat=candles` view (231 characters, no products) stays "not checked", and the contact page is checked [M, `section-compare.mjs` lines 81 to 85]. So the new finder reads 1 to 5 more pages.

Why turn it on:

- It repairs real faults of the old finder: low bands (the old finder needed 120 px; the code names a trust bar of 114 px and 117 px that gave a false "extra section"), wrappers without a box, and pages with no bands [M, `qa-visual.mjs`].
- Every next step uses the finder: the validation builds, the pixel pairs, the saved React side. Change it one time, before the pass rate is measured and before a customer pays on a score.

The two controls:

1. Run the old finder with A4 and the new finder with A4 on the three drafts we have (T6, T7, M1). Label by hand each finding that only one of them reports: real or false.
2. Run the new finder two times on one theme. The band count per page must be equal, and the scores must be within 0.5 points (rule F2).

Also count the pages by finder type (`layout`, `background`, `page`). A `page` fallback gives one band, so presence is 100% for that page by design. And use M1 as a recall test: the new finder must list its three known faults.

Turn it on if control 1 shows no new false "missing section" and control 2 passes.

The cost of false findings:

- **AI:** $0.007 to $0.019 per listed finding per round [M: $0.12 for 17, $0.40 for 48, $0.66 for 34]. Ten false findings cost $0.07 to $0.19 a round. This is small.
- **Score:** one false "missing section" costs 0.47 points on a site of 106 bands and 2.9 points on a site of 17 bands [E]. T7's best was 91.4% against a goal of 92%.
- **After D1:** a wrong "failed" means a free second build ($1.75 to $7.80 of AI) or a refund ($199 for Medium). In T7 a wrong score cost $2.02 of AI [M].
- So count false findings by hand, per site size. The AI dollars are not the cost that matters.

The version number:

- Both check scripts write `scoringVersion` into their reports [M]. No server code reads it; `qa.ts` only declares the field [M].
- `runConvergenceLoop` compares each new score with the history and with the best check (`best`, `previousScore`, `regressed`) [M, `convergence.ts`]. It has no version test.
- `refreshQaScripts` copies the newest scripts into each build before every check [M]. So an old build gets the new finder at its next check.
- Result without a fix: an old build can get a false "regressed" mark, a keep-best restore of an older theme, or a false round result.
- With the bump to 3: store the version in each `score_history` entry. When the version changes, the new check is a new baseline: no "regressed" mark, best = this check, no round result.

Who decides: the developer. No price changes. Tell Patrick one line: the match score of an old build can move at its next check. After the checkout of D1 exists, a scoring change also changes who pays. Then use a new version for new builds only.

### I2. The pixel check: a report line, or part of the score?

**Best: a report line only, in the owner's view. Not in the score. No pixel threshold makes findings yet.**

- Test F2 does not pass for today's score: one theme scored 90.5% and 86.5% [M]. A fourth, noisier part makes that worse. After D1 the score decides payment.
- **No safe threshold exists yet, because nobody counted false alarms.** The sources hold two true cases (the dark panel, the missing fonts) and no count of pairs that were flagged but look the same. The per-pair values are in the F4 files on the server; I did not see them.
- The two example rules have faults that the check's own formula shows [E, my calculation with `ciede2000` from `qa-visual.mjs`]:
  - **"Colour ΔE over 10" misses much.** The value compares the average colour of the whole band. A black panel must cover about 20% of a cream band to reach 10. At 10% of the band it gives 4.8. A whole band in the wrong light tone (cream against sand) gives 4.6. A font change gives 0.7.
  - **"Look under 0.85 with text 90% or more" floods.** The look value holds the height. A 15% height difference alone gives 0.85. A missing font changes each band with text. That is one cause and one finding per band.
- The pixel count itself is fragile. It has no anti-alias rule and no left-right alignment. A text block that moves 1 px marks each letter edge.

What to do, in this order:

1. **Fix the fonts first (I4).** If not, each labelled pair shows the font fault.
2. **Add two exact probes** (no pixels, no noise):
   - Fonts: compare the computed `font-family` of headings and body text on both sites. Give one finding per site.
   - Background: compare the computed background colour of each pair. The finder stores it already (`background`). Two computed colours have no noise, so a low line is safe (ΔE 3 [E]).
3. **Label about 100 pairs** as "looks the same" or "looks different", from the builds of D3. Run the pixel check two times on one theme: the flags must be equal.
4. **Then test these finding rules on the labels:** height differs by more than 25% with text 90% or more; the main colours of the band differ (the share of each main colour, not the average). Accept a rule when 90% or more of its flags are real.
5. **One finding per cause, 3 at most per page**, with the three small pair pictures. The fixer can open those. The full-page pictures were over 5 MB and were refused [M].

Who decides: the developer, while it is a report line. A place in the score, or a new gate for "passed", changes who pays: Patrick decides, later, with the label data. Do not show a raw "look %" on the customer's build card before step 3.

### I3. When the pixel check runs

**Best: at desktop width, on every full check, for now. Do not build "first and last".**

- Desktop width is how the code runs today [M, `section-compare.mjs` lines 160 to 167]. A mobile pass needs a second split into bands. No layer compares the mobile width today. That gap is larger than this timing question, and it is not work for this week.
- The time: +3 minutes per check of 11 pages (from the brief). T7 ran 4 checks in 85 minutes [M]. Every check adds 12 minutes (14%). First and last adds 6 minutes (7%). On a build with 2 checks the options are equal.
- "Last" is not known when a check starts. The loop decides after the score. A separate last pass must load each page again, and costs more than 3 minutes.
- A pixel pass after each round shows what the score cannot see: a fix that repairs text and breaks the layout. The keep-or-roll-back rule (I6) needs that signal. The labels of I2 need the data.
- Get the time back in other places:
  - **I8** saves half of the page pictures, and about 20 to 30 minutes of a build like T7 [E].
  - **I6** checks only the changed pages.
  - **Pictures:** the check saves three pictures for each pair with ΔE over 2.3 [M]. A dark panel on 5% of a band gives 2.4 [E]. So almost each pair writes files. Save pictures only for pairs that the report lists. I did not time this; read `pixelMs` before and after.

Who decides: the developer.

### I4. The website's fonts in the theme

**Best: c and b together. Never a for Google Fonts.**

| | a: hosted link | b: files in the theme | c: Shopify font picker |
|---|---|---|---|
| Licence | Google: fine | Open fonts: fine | Fine |
| Privacy | Visitor IP goes to Google | Clean | Clean |
| Customer can change the font | No | No | Yes |
| Reliability | A second host | Shopify's CDN | Shopify's CDN |
| Looks the same | Yes | Yes | Not always |

- **a:** a German court ordered a site owner to pay €100, with a fine of up to €250,000 as the threat, for the Google Fonts link [W, secondary reports]. The link also adds a second host to each page load. Do not put this risk into a customer's store.
- **c:** the picker is the editor control that an "editable theme" promises. It covers most fonts. Of the 9 font families on 5 of our test sites, I checked 8: 7 are in Shopify's list [W]. "Cormorant Garamond", the heading font of Hearth and Wick, is not; only "Cormorant" is. A near match or a missing weight shows in the pixel check.
- **b:** the same files give the same look. Google's fonts have open licences that permit this; keep the licence text with the files. The files are small: 21 to 37 KB each on 3d furniture [M].

The design:

1. **A script finds the fonts, not the AI.** It reads the families, weights and sources from the live site and writes `qa/state/fonts.json`. It downloads open fonts into `assets/`. Cost: $0 of AI.
2. **The theme setup step writes three settings:** a heading font and a body font (`font_picker`, default = the same family or the nearest), and a checkbox "Use the fonts from your website" (on when the files are in the theme).
3. **Order of work:** b first. It repairs each test site now, Cormorant Garamond too. Then c.
4. **Other cases:**
   - Font files inside the customer's own source (3d furniture: DM Sans and Instrument Serif [M]): copy them, as we copy the images. Name them in the build report.
   - A licensed font service such as Adobe Fonts: do not copy. Link the customer's own kit, and tell the customer to add the store's domain to the kit. This is the only use of option a.
5. **The check gets a font probe** (I2), so a missing font is one exact finding.

Who decides: the developer decides the method. Patrick must OK two customer texts: one line in the report ("your site uses these font files; check that your licence covers your store") and one sentence in the Terms (the customer has the right to use the fonts and images of the site).

### I5. Finding IDs without the percent

**Best: normalise both sides when keys are compared. No migration. But the premise needs a correction.**

- **Old "It's fine" marks do not hold the percent.** The server makes the stored key with `issueKey()`. That function removes "(N% match)" and the band number, and turns each number into `#` [M, `server/factory/accepted-issues.ts`]. The page and the check script use the same rule, and a test holds them equal [M, `tests/build-panel.test.ts`]. I read the code, not the stored marks on the server.
- Five places make a key today [M]:

| Place | Rule |
|---|---|
| `accepted-issues.ts` (stored marks) | No percent, no band number, numbers as `#` |
| `differences.ts` and `qa-shared.mjs` | The same |
| `fix-steps.ts` `stableTitle` (fix records, A6) | No percent, no band number |
| `qa.ts` line 168 ("fixed since the last check") | Raw title, with the percent |
| `cloud/src/qa/summary.ts`, table `qa_rounds` | Raw title, with the percent |

- **The work that is left:** the last two rows. There, a text finding that goes from 56% to 70% counts as "fixed" in the summary that the fixer reads. Use `stableTitle` on both sides at compare time, also for keys read from the Cloud table. Those rows live one round and are pruned. No migration.
- Do not change the format of the "It's fine" key. Then no mark lapses for this reason.
- **The real risk for old marks is I1.** The new finder changes bands, and a band's title is part of the key. A mark on a section finding can stop matching. Accept it: the feature is 3 days old and sign-up is by invite. Count and log the marks that no longer match. Do not let them lapse silently later, when customers have many.

Who decides: the developer.

### I6. Keep a fix only when the next check proves it helped (B4)

**Best: option a, in two stages, with one check per round and not one per step. Keep option c (keep-best) as the last safety net.**

- **Option b does not work with steps that run two at a time.** A restore of the pre-step snapshot puts back each file of the theme [M, `snapshot.mjs`]. It removes the work that the other step pushed in that time. A snapshot per step also costs minutes: it reads each file with a pause of 0.35 s.
- **Option c alone leaves two faults [M]:** the Opus step made 11 edits and pushed nothing ($1.36), and keep-best removed two rounds ($2.02 of $7.80). The restore writes the theme only; the workspace keeps the removed edits, and a later step can push them.
- **Option a repairs both.** But one check per step costs time. A change to a shared file needs the home page and one page of each template. On a 10-kind site that is a full check of 13 to 20 minutes [M]. A round of 3 steps then needs about 1.6 full checks, where today it needs 1 [E].
- The 4 fix rounds of T6 and T7 hold no real regression; both drops in T7 were check errors [M, plan 2.2]. So build for the common case and pay extra only when a page loses.

Stage 1 (now, low risk):

- After each step the factory pushes what differs. `uploadToDraft()` and `syncStatus()` exist [M, `theme-sync.ts`]. The AI may still push, so it sees Shopify's error on bad Liquid and can repair it.
- Record the files of each step. If no file changed, the step is "no progress" and nothing is checked.
- A keep-best restore also writes the workspace and deletes files that the round added.

Stage 2 (after F1 and F2 pass, and after I8):

- One check of the changed pages after the round. Compare page by page, as in the plan (2.2). Each page step owns its pages, so a loss names its step.
- Roll back only the files of that step, from the round's snapshot. If a page lost and a page step and the shared step both changed it: put the shared files back, and check that page one more time.
- Run the reject branch as "log only" on the builds of D3. Turn it on when test F3 passes and the log shows no false reject.

Cost, time, risk in short:

| | a, staged | b | c |
|---|---|---|---|
| AI at risk | Only the steps that lose | The same | Whole rounds ($2.02 in T7) |
| Time per round | About today's, after I8 | More: one snapshot per step | Today's |
| Main risk | The push path changes | Removes the other step's work | Edits never reach the theme |

Who decides: the developer. Patrick's card D8 is the money rule that goes with it.

### I7. M1-fix now, or the page instructions first?

**Best: the instructions first, then M1 again (limit $1.00). No M1-fix on the old build.**

- The fault has a cause that a fix round does not remove. The plan step names the template (`product.json`). The page instructions then ask for "schema settings for every visible string", "seeded with the React data" [M, `inventory.md`, `page.md`]. For a product template that gives the text of one product on every product page. No file says that the template must read the product's own data. The standard model fills that gap by itself. The cheaper model does what the text says.
- Put the rule in for all models, not only for cheaper ones: "A product, collection or article template reads the page's own object (title, price, pictures, text). It never holds the text of one React product."
- Add a free probe to the check: two pages of one template must not show the same main content. Make it a blocking finding (D5). The score cannot see this fault: 90.5% against 90.7% [M].
- M1 again is a clean compare: the same site, the same model, one more rule. Expected cost about $0.65 [M: M1 cost $0.63].
- If the new build fails only by a small amount, run one fix round on it (limit $0.60). Both tests together: $1.60 at most.
- M1-fix on the old build answers a question that is half out of date after the rule. And it needs its own pass rule first, because the score is not enough.
- The plan's own rule was: "If it fails on rule 3 only: read the findings. Do not run it again." The findings point to the instructions.
- Priority: low (see D9). The rule and the probe are quality work for every build, so do them now. The paid run can wait for a free hour.

Who decides: the developer writes the rule and the probe. The $1.00 run is Patrick's card D9. A move of customer pages to the cheaper model stays Patrick's decision.

### I8. Reuse the React side from check 1 (A5)

**Best: now. Do it before stage 2 of I6.**

- Time: the checks were about 60 of the 85 minutes of T7 [M]. If each later check takes half the time, 3 later checks save 20 to 30 minutes [E].
- The keep-or-roll-back rule depends on it: "The React side comes from a capture saved at check 1, so the React side cannot change between checks" (plan 2.2).
- It removes React-side noise. On one theme the home page had 2 of 6 and then 2 of 13 controls "same" [M]. Test F2 needs that noise gone.
- It would have stopped the T7 fault: the click check lost 10 of 11 React pages at checks 3 and 4 [M].
- It makes the pixel check cheaper: 2 of its 4 page pictures are React pictures.

Order: sections and page pictures first, then the click results.

Three guards:

1. Save a page only when its capture is healthy. Capture a "not checked" page again at the next check.
2. Key the saved side on the site address, route, viewport, finder version and scoring version. Capture again when a person starts a check on another day; the customer can change the site.
3. The page must be still before the capture (A3). The working tree adds the "no motion" style before the scroll-through now [M, `settle()`]. I did not run it.

Who decides: the developer.

---

## 3. Order of work for this week

1. **Today, $0:** the two finder controls (I1). Then turn the finder on, with the version stored in the score history.
2. **The page rule and the "same content" probe** (I7), and the pass rule with blocking findings (D5).
3. **Fonts** (I4): the script, the settings, the font probe.
4. **The saved React side** (I8). Then free tests F1 and F2.
5. **Keep-or-roll-back, stage 1** (I6). Stage 2 as "log only".
6. **Then the paid builds, on the frozen check:** M1 again (limit $1.00), and V5, V7, V10 with sites from outside (D3).
7. **Pixel rules** (I2): label the pairs of these builds, then decide the finding rules.

Steps 1 to 5 need no decision from Patrick. Step 6 needs D3 and D9.

---

## 4. Points where the sources do not agree

- **Finder gain on 3d furniture.** The reports give "93.4% to 98.0%, 15 to 8 findings" to the new finder with A4. My replay gives the same 8 findings to repair A4 alone (I1). One run on the server (old finder with A4) confirms it in minutes.
- **"5 pages read" on Hearth and Wick.** The code comment says the shop category view stays "not checked" (I1). The update for Patrick says "5 to 0". One of them is out of date.
- **"It's fine" keys with the percent.** Not in the code (I5).
- **The version number.** The reports say it lets rounds compare like for like. No code compares it (I1).
- **Check repairs A2, A3, A6.** `TODO.md` lists them as open. The working tree holds code for all three [M: the coverage guard in `interaction-verify.mjs`, the style before the scroll in `settle()`, `stableTitle` with a test]. I did not run it.
- **Card D3 against my card of 2026-12-02.** My card proposed all 11 tests ($64). The update proposes the three key builds ($47). I agree with the update (D3).
- **Card D8, $3.81.** The two test builds give $3.82. With Eco Eli it is $4.46.
- **"The meter matches the bill within 1 to 3%."** That number comes from a calculation on old days. Nobody compared a new day after the fixes (test V2, free). Do it before packs are sold.
- **M1's three faults.** By the recipe the footer form belongs to the theme setup step, not to the cheaper model (D9).

---

## 5. What I am not sure about

- **The F4 reports are on the server.** I did not read them. The finder result in I1 is a replay from the saved T7 checks. It reproduces both "before" numbers, but the band counts of the new finder are not in my data.
- **Real pixel values.** I saw no look value or ΔE of a real pair. The ΔE numbers in I2 come from the check's formula on example colours.
- **The "+3 minutes" of the pixel check** comes from the brief. I did not see `pixelMs`.
- **Stored marks.** I read the key code, not the "It's fine" marks on the server.
- **The M1 theme files.** I did not open them.
- **Shopify's rules.** I read the pages through a tool that gives a summary. Shopify does not publish who gets the theme exemption. Forum posts are not policy. Ask Shopify.
- **The font list.** I checked 8 of 9 families through the same tool. "Nunito Sans" is not checked.
- **Buyers.** No source says what a buyer pays. The loss shares in D2 show where the line is, not on which side demand falls.
- **Time numbers** for I3, I6 and I8 are estimates from two builds.
- **The Munich ruling** is one first-instance case, read in secondary reports.

---

## Appendix A: how I made the numbers

- **Kept per sold site and margin (D2, D4, D9):** the formula of the price evidence, appendix A: (P × 0.9 − (0.035 P + 0.30) − AI × 1.25 − 5.00 − 2.50) ÷ (P × 0.9). It gives the margins of that report again: 84 / 89 / 91 and 79 / 84 / 87.
- **Loss share (D2):** 1 − kept(A) ÷ kept(B).
- **Refund against the cheaper model (D9):** saving = (Sonnet median − Haiku median) × 1.25. One more refund in 100 orders = (P + 0.035 P + 0.30) ÷ 100 per order.
- **Pass-rate range (D3):** exact binomial interval, 95%.
- **95.1% (D5):** 0.5 × 95.5 + 0.3 × 91.3 + 0.2 × 100. M1's click score, from its total, is 76.8%.
- **Finder replay (I1):** `data-after-deepseek/3d_furniture_fresh_test_/checks/sections-2.json`, `-3.json`. Check 2: 98 of 106, 9 findings, `/journal` a missing page. Check 3: `/journal` has 7 sections, 1 matched, 6 missing, text 89.9%. Check-2 theme with `/journal` open: 99 of 106 and 6 + 1 text, 1 + 6 missing, 1 extra = 15. Without `/journal`: 98 of 99 and 8.
- **Score cost of one false "missing section" (I1):** 50 ÷ bands.
- **AI per finding (I1):** round cost ÷ findings listed (`rounds.csv` numbers in the plan).
- **ΔE examples (I2, I3):** `rgbToLab` and `ciede2000` from `qa-visual.mjs`, on cream (#faf6ef), sand (#efe6d8), ink (#2a211c) and black mixed by area. Look examples: `lookScore`.
- **Check time (D11, I3, I8):** 13 to 20 minutes for 11 pages; +3 minutes for the pixel check.
- Scripts: in the session scratch folder. They read files only.

## Appendix B: web sources (read 2026-12-02)

| Source | What |
|---|---|
| shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements | Requirements 1.2, 1.2.1, 5.1.1 |
| shopify.dev/docs/api/admin-graphql/latest/mutations/themeCreate | `write_themes` and the exemption |
| shopify.dev/docs/storefronts/themes/architecture/settings/fonts | The font library; fonts in theme assets |
| shopify.dev/docs/apps/launch/distribution/revenue-share | 0% of the first $1,000,000; 2.9% fee (search result) |
| community.shopify.dev, threads 35406 and 35773 | Exemption refused; billing for unlisted apps (forum posts) |
| theregister.com/2022/01/31/website_fine_google_fonts_gdpr | The Google Fonts ruling (secondary report) |

## Lines for `TODO.md` (I did not edit it; this review is read only)

- You (Patrick's cards): my review proposes changes to D4 (show prices now, sell later), D6 (free trial by scope), D9 (instructions first, then M1 again, $1.00), D11 (quote above 20 kinds and above 25 products for now), D12 (ask Shopify first).
- You: new card "what passed means": 92% or more, and no blocking finding.
- Claude: finder controls (old finder with A4 against new finder with A4 on the T6, T7, M1 drafts; two runs on one theme), then finder on; store the scoring version in `score_history` and start a new baseline when it changes.
- Claude: page rule for product, collection and article templates (all models); check probe "two pages of one template show the same content"; blocking findings.
- Claude: fonts: a script writes `qa/state/fonts.json` and copies open fonts into `assets/`; `font_picker` settings and the checkbox; font probe in the check.
- Claude: A5 (saved React side) before B4 stage 2; B4 stage 1 = factory push after each step, workspace restore, delete added files.
- Claude: use `stableTitle` in the "fixed since the last check" compare (`server/factory/qa.ts`, `cloud/src/qa/summary.ts`).
- Claude: correct "5 pages read" and the finder gain in the reports after the controls.
- You: ask Shopify about the theme exemption and the billing rule before D12.

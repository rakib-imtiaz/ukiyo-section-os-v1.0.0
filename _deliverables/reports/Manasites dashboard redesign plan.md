# Manasites dashboard redesign plan

Step 1 of the redesign: how every screen looks today, what is wrong, and what changes. Nothing in the app has changed yet.

Approve the direction and the decision cards at the end. Then step 3 builds it, page by page.

*6 December 2026*
*Step 1 of 3: capture and plan*
*Screens from the local demo (`npm run hosted:dev`), 1440 and 390 wide, light and dark*

## At a glance

<!-- cols 50 -->

### What I looked at

- **151 pictures** of the web app, the payment flow and the Admin console, at 1440 × 900 and 390 × 844, in light and dark. All are in `_deliverables/redesign/2026-12-06-capture/`.
- Two accounts: a new customer (no builds) and a customer with a finished store build. The Admin console as the owner.
- 7 reference pictures for screens the demo cannot reach: the live Compare and Still different tabs (29 Nov) and the real Stripe test-mode pages (today's pilot).
- The build panel layouts you saw on 29 Nov (A to E) and the OK'd build chat plan.

### The five biggest problems

1. **Boxes inside boxes.** Almost everything is a bordered card, and many cards hold more cards. Tiles, pills and borders compete, so nothing leads the eye.
2. **Rules before actions.** The credits menu, Settings, the wizard and Stores show long paragraphs of rules before the button you came for.
3. **The build panel is a crowded drawer.** It covers 95% of the screen and stacks 8 blocks in 3 different styles. The pages and the compare view, the parts people want, come last.
4. **The main action is not clear.** On a finished build, blue "Rebuild" (it costs credits) is the main button, and Download hides in a green box. Turned-off buttons look almost on. The top bar has 4 pills of equal weight.
5. **It looks like a developer tool.** Mono type for money and labels, a black terminal block, upper-case labels, and text such as "React band at y=2209 (340px, 5 media, 0 links)".

<!-- col -->

### The direction in five lines

1. **Clear desk:** a porcelain frame with one raised canvas. Lines and space replace boxes. Cards only for real things: a build, a page, a store.
2. **One action colour.** Ink text, blue `#4055E8` for actions, lime `#D9F24A` only as the "now / goal reached" signal. Dark mode uses the landing page's night `#0E1016`.
3. **Type with jobs.** Sora for titles and big numbers, Inter for all other text, DM Mono only for code and store addresses. Sentence case.
4. **One main action per screen,** and decisions as cards that show the cost first. Credits and account move to the rail; the top bar goes.
5. **The build becomes a full page:** a status strip, a grid of page pictures, a slider compare, and a left column for activity now and the build chat later.

### What you decide (section 12)

Ten decision cards. Each has a default. Reply **"OK all"** to take every default, or name the card you want to change.

<!-- /cols -->

## 1 · Design direction

<!-- cols 50 -->

### Why this direction

- You asked for premium, professional and friendly, and not the AI-video mock look. Premium product tools (Linear, Stripe, Vercel) share three habits: calm surfaces, one strong action colour, and very few borders. This plan uses those habits with the Manasites colours you already have.
- The landing page is already dark night `#0E1016` with Sora titles. The app's dark mode uses a different navy (`#15171F`). One night colour makes the site and the app feel like one product, which also helps the promo video.
- The app already loads Sora, Inter and DM Mono. No new font is needed. The fix is to give each font one job.

### What I kept, and what I changed

- **Kept:** porcelain `#F4F3EE`, ink, blue buttons, the lime dot, Sora / Inter / DM Mono, Lucide icons, the phone tab bar with the round New build button.
- **Changed:** lime is now `#D9F24A` (your brand value; the app uses `#D9F05B`, a small shift). Periwinkle `#8B93F8` becomes the link and focus colour on dark, because white text on a lighter blue such as `#5B6EFF` fails contrast (4.1:1).
- **Removed:** the faint grid backdrop, the blue-and-lime bar under every title, corner brackets around icons, upper-case mono labels, and the black terminal blocks in customer views.

<!-- col -->

### Rules for every screen

- **Surfaces.** The frame is porcelain. Each page sits on one canvas with a 16 px radius and a hairline. Inside it, use space and lines; use a card only for a real object.
- **Depth.** Cards have a hairline and no shadow. Only menus, dialogs and toasts float, with one soft shadow.
- **Spacing.** A 4 px grid: 4, 8, 12, 16, 24, 32, 48, 64. Page padding 32–40 on desktop, 16 on phones. Sections 24–32 apart.
- **Radius.** 8 for buttons and fields, 12 for cards, 16 for the canvas and dialogs. Pills only for status tags.
- **Colour use.** Blue only for the main action, links, focus and "running". Lime only for "now" and "goal reached". Green, amber and red only for status.
- **Text.** Body 14 px, help 12.5 px, max 64 characters per line. One line of help under a control; the rest goes behind "How it works".
- **Motion.** 150 ms for hover and press, 220 ms for menus and sheets. Bars grow smoothly. No motion when the system asks for reduced motion.
- **Phones.** One column, 16 px sides, 44 px touch targets, menus and dialogs as bottom sheets, the main action in a bar at the bottom. Nothing scrolls sideways at 390.

<!-- /cols -->

![Colour roles in light and dark. Contrast is on the swatch name (text on its background).](../redesign/wireframes/dd-colours.png "hmm=112")

<!-- pagebreak -->

### Type

![Type scale: Sora for titles and numbers, Inter for text, DM Mono for code only](../redesign/wireframes/dd-type.png "hmm=150")

<!-- pagebreak -->

### Components and system

![Components in light and dark: buttons, status tags, filter chips, fields, the cost meter, match rings and a toast](../redesign/wireframes/dd-components.png "hmm=98")

![Spacing, radius, depth, motion, icons and loading](../redesign/wireframes/dd-system.png "hmm=60")

## 2 · App frame and the Builds list

<!-- cols 62 -->

![Builds, new account, 1440 light](../redesign/2026-12-06-capture/builds-empty-1440-light.png "h=900 hmm=62")
![Same, phone](../redesign/2026-12-06-capture/builds-empty-390-light.png "h=844 hmm=62")

![With a finished build, 1440 light](../redesign/2026-12-06-capture/builds-finished-1440-light.png "h=900 hmm=62")
![1440 dark](../redesign/2026-12-06-capture/builds-empty-1440-dark.png "h=900 hmm=62")

<!-- col -->

### What's wrong

- **Top bar:** four pills of equal weight (Local demo, credits, email, Sign out). The email is a pill. Sign out is as loud as the credits.
- **Rail:** upper-case mono group labels for three links. Most of the rail is empty. Dark mode is a switch at the bottom.
- **Two main buttons** say the same thing: "New build" and "Start a build".
- **Four stat tiles** with big mono zeros. For a new account they say nothing; on a phone they push the empty state below the fold.
- **The welcome card** stays after the first build. It holds three boxed steps and a "Buying more credit" note.
- **Build cards** show an icon on a grid, not the website. One card sits alone in a three-column grid.
- **Decoration:** a grid backdrop, a blue-and-lime bar under every title, and corner brackets around the empty-state icon.

<!-- /cols -->

<!-- pagebreak -->

![After: the Builds list with credits and account in the rail, status chips and real pictures (sketch, sample builds)](../redesign/wireframes/wf-builds.png "hmm=118")

<!-- cols 50 -->

### What changes

- The top bar goes on desktop. **Credits** (the number and "Add credits") and the **account menu** (email, theme, sign out) move to the bottom of the rail. On phones a slim top bar keeps the logo, the credits and the account.
- **Status chips with counts** (All, Building, Waiting, Needs you, Ready) replace the four tiles. They also filter the list.
- **Each card shows the website picture** that "Is this your website?" already takes. One status line says what happens and what to do: "Waiting for a free build slot", "Stopped: budget used · Raise the budget, then Resume".

<!-- col -->

- **A building card** shows a thin progress bar and the cost so far.
- **Cards or list:** a switch for people with many builds. Phones always get the list.
- **One main button:** "New build", top right. "Local demo" becomes a small "Demo" tag next to the logo.
- **Dark mode** moves into the account menu: Light, Dark or System.

<!-- /cols -->

## 3 · First run (new account)

<!-- cols 62 -->

![Today: a new account, 1440](../redesign/2026-12-06-capture/builds-empty-1440-light.png "hmm=96")
![Today: phone, full length](../redesign/2026-12-06-capture/builds-empty-390-light.png "h=1600 hmm=96")

<!-- col -->

### What's wrong

- A new customer sees **four things at once:** a welcome card, three numbered boxes, a credit note, four zero tiles and an empty state with its own button.
- **The promise** ("Give Manasites your website, and the AI engine rebuilds it as a Shopify theme") is in small grey text at the bottom.
- The phone shows the welcome card and the tiles first. **"Start a build"** is about three screens down.
- Nothing shows what a finished build looks like.

### What changes

- **One welcome** with one big promise, one main button ("Start your first build") and one quiet button ("Connect a store first").
- **A real picture** of a finished build workspace next to it. No icon art.
- **Three steps in one line,** with no boxes. Credits get one sentence and a "How credits work" link.
- No tiles until there is something to count. After the first build, this view is gone and the normal list shows.

<!-- /cols -->

<!-- pagebreak -->

![After: the first-run view (sketch)](../redesign/wireframes/wf-first-run.png "hmm=150")

## 4 · Build panel → build workspace

<!-- cols 62 -->

![Today: a finished store build, 1440 light (full length)](../redesign/2026-12-06-capture/panel-done-overview-1440-light.png "hmm=128")
![Phone, dark, full length](../redesign/2026-12-06-capture/panel-done-overview-390-dark.png "hmm=128")

<!-- col -->

### What's wrong

- **A drawer over the list.** It covers 95% of the screen, so the list behind it is just a grey strip with a cut-off logo.
- **Eight blocks stacked:** header, spend bar, match card, tabs, status row, green ready box, a black build map, a black live log, a timeline. On a phone this is about 2,600 px long.
- **Three visual styles** in one panel: light cards, black terminal blocks and mono labels ("Store build", "WHAT THE BUILD IS DOING").
- **The wrong main button.** On a finished build, blue "Rebuild" leads. Rebuild costs credits. Download and Preview are a white button inside the green box.
- **Turned-off buttons** ("Run check", "Fix differences") are pale blue and look almost on. The reason is in grey text to the side.
- **Waiting builds** show "56:16:57 last run" for a build that never ran.

<!-- /cols -->

<!-- pagebreak -->

### Today: Compare, Still different, Live code, menus

![Compare with data (live, 29 Nov)](../redesign/2026-12-06-capture/ref-live-2026-11-29-panel-compare.png "hmm=62")
![Still different (live, 29 Nov)](../redesign/2026-12-06-capture/ref-live-2026-11-29-panel-differences.png "hmm=62")

![Live code tab](../redesign/2026-12-06-capture/panel-done-livecode-1440-light.png "hmm=56")
![The "…" menu wraps its two items](../redesign/2026-12-06-capture/panel-more-menu-1440-light.png "hmm=56")
![Rebuild dialog: no cost shown](../redesign/2026-12-06-capture/panel-rebuild-dialog-1440-light.png "hmm=56")

<!-- cols 50 -->

- **Still different speaks code:** "React band at y=2209 (340px, 5 media, 0 links)". The owner needs "A section is missing: 'Cedar & Smoke…'" and three buttons.
- **The match ruler** has dozens of tick marks and two numbers for one idea (the score and the 92% goal).

<!-- col -->

- **The Rebuild dialog** does not say what it may cost. It only says "It can use what is left of its budget".
- **Menus** are too narrow, so "Preview the draft theme" wraps to two lines.

<!-- /cols -->

<!-- pagebreak -->

### Today: a build waiting for credits, and the build map while it runs

![A draft build (demo build, 6 Dec)](../redesign/2026-12-06-capture/panel-fern-after-1440-light.png "hmm=72")
![The build map while it builds (panel lab, sample data)](../redesign/2026-12-06-capture/fixture-buildmap-building-1440-light.png "h=600 hmm=72")

<!-- cols 50 -->

- **The draft message contradicts itself:** "This build needs $6.37 of credits and $6.37 is free. Add credits in Settings → Credits, or lower 'Budget per build'."
- **Start and Stop** show side by side on a build that has not started. The list card cuts the message to "This build needs $6.37 of credits and $6.3…".

<!-- col -->

- **The build map** packs 7 steps, 6 page mosaics, a file counter, the helpers at work and a cost line into one black block. It holds good facts, but it is hard to read at a glance and it does not match the light page around it.

<!-- /cols -->

<!-- pagebreak -->

### After: the build workspace while it builds

![Building: status strip, activity column and pages grid (sketch)](../redesign/wireframes/wf-workspace-building.png "hmm=122")

<!-- cols 50 -->

- **A full page** with its own address (`#builds/<id>`), not a drawer. The rail folds to icons to give room. "← Builds" goes back.
- **The status strip** (from layout E): one plain sentence, a 5-step bar, and three numbers: Time, Pages, Match. The match shows only after a check.
- **Cost stays in view** in the header: "$0.84 of $6.37 credits" with a thin bar and the forecast mark.

<!-- col -->

- **Left column: Activity.** Plain sentences by default ("Home page: 3 sections written"); "Detailed" shows the file log for people who like it. **The build chat docks here later.**
- **Right: tabs** Pages · Compare · Still different · Code. Pages is a grid of page pictures that fill in as sections are written (layout E).
- Pause, Stop and "…" sit top right. The black terminal blocks go.

<!-- /cols -->

<!-- pagebreak -->

### After: a checked build, and one page compared

![Ready and checked: next steps as cards, a match ring per page (sketch, sample numbers)](../redesign/wireframes/wf-workspace-done.png "hmm=86")
![Click a page: slider compare and its differences in place (sketch)](../redesign/wireframes/wf-workspace-compare.png "hmm=86")

<!-- cols 50 -->

- **The main button follows the state:** Preview in Shopify (store build), Download .zip (zip build), Resume (stopped), Fix them (differences waiting). Rebuild, Copy link and Delete live in "…", and the Rebuild dialog shows "up to $X".
- **Next steps as cards** with the cost first: "Fix 3 differences · About $0.70 · Fix them / Look first". Publishing steps sit in a second card.

<!-- col -->

- **The page view** (layout D): a page list with the match per page, a slider compare (your website | the theme), Desktop / Phone, and "Refresh pictures".
- **Still different, in plain words,** each with Show me · Fix this · It's fine. "Show me" frames the spot on the picture. A dark bar collects the fixes: "1 fix waiting · about $0.25 · Fix now".

<!-- /cols -->

<!-- pagebreak -->

### After: the build workspace on a phone

![Phone: building, and compare on a ready build (sketch)](../redesign/wireframes/wf-workspace-phone.png "hmm=150")

<!-- pagebreak -->

### Where the build chat docks

![Build chat dock: chat left, preview right; Chat and Preview tabs on a phone](../redesign/wireframes/wf-chat-dock.png "hmm=120")

## 5 · New build wizard

<!-- cols 62 -->

![Step 1 today, 1440](../redesign/2026-12-06-capture/new-1-website-1440-light.png "hmm=60")
![Step 1, phone](../redesign/2026-12-06-capture/new-1-website-390-light.png "h=1300 hmm=60")

![Review today, 1440 (full length)](../redesign/2026-12-06-capture/new-3-review-1440-light.png "hmm=70")
![Review, phone (top half)](../redesign/2026-12-06-capture/new-3-review-390-light.png "h=1500 hmm=70")

<!-- col -->

### What's wrong

- **A marketing-size title** ("Build a Shopify theme from your website") on every step, with a two-line intro. The step itself starts at y = 340.
- **The step bar is three big boxes** with mono numbers. After "Send it to my Shopify store" it **changes to four steps** (Website, Store, Permissions, Review).
- **The review step** is three columns of paragraphs: "How it runs" alone has 77 words. The cost estimate is in the middle of a sentence.
- **"Start building"** is pale blue until the rights box is ticked, and looks almost on.
- **Cancel, Back and Next** are spread across the width under the card, and move down as the card grows.
- **A dead end:** when "Is this your website?" fails with "A preview is already running for your account", "Yes" is off and there is no "Try again" or "Skip this check".

<!-- /cols -->

<!-- pagebreak -->

![The website check: an error with no way out](../redesign/2026-12-06-capture/new-1b-website-check-result-1440-light.png "hmm=54")
![Delivery step: three steps](../redesign/2026-12-06-capture/new-2-delivery-1440-light.png "hmm=54")
![After "Send it to my Shopify store": four steps](../redesign/2026-12-06-capture/new-2b-store-picked-1440-light.png "hmm=54")

<!-- cols 50 -->

### What changes

- **Title "New build"** at page-title size. The step title ("Check and start") says what to do now.
- **A small stepper** with the same steps the whole way. If the store path adds a step, show it from the start as "Store (if you choose one)".
- **A summary column** on every step: the name, the source, then the estimate as a big number ("$5 – $11") and the most it can use ($10.00).

<!-- col -->

- **The review step** becomes short facts: the website picture with the pages as chips, "You get", "Checking", then the rights box.
- **One bottom bar:** Cancel left; Back and the main button right. The main button says the cost: "Start building · up to $10.00".
- **Errors always have a way out:** "Try again" and "Skip this check" on the website check.

<!-- /cols -->

<!-- pagebreak -->

![After: the review step with a summary column and a bottom bar (sketch)](../redesign/wireframes/wf-wizard.png "hmm=150")


## 6 · Stores

![Stores today: no store yet, 1440](../redesign/2026-12-06-capture/stores-empty-1440-light.png "hmm=92")
![With saved stores, 1440](../redesign/2026-12-06-capture/stores-saved-1440-light.png "h=1500 hmm=92")
![Phone](../redesign/2026-12-06-capture/stores-empty-390-light.png "h=1800 hmm=92")

<!-- cols 50 -->

### What's wrong

- **The setup guide comes first,** even when stores are saved. "Your stores", the list people return for, is at the bottom.
- **The content column** starts 115 px right of the page title. Settings and the wizard do the same.
- **The video card** sits above the steps and pushes them down.

<!-- col -->

### What changes

- **Your stores first,** as rows: name, address, "Connected · tested 2 min ago", Test and "…".
- **"Connect a store"** is the main button. The setup steps follow, with the video beside them on desktop.
- **All pages share one left edge** for the title and the content.

<!-- /cols -->

<!-- pagebreak -->

![After: Stores (sketch)](../redesign/wireframes/wf-stores.png "hmm=150")

## 7 · Settings

<!-- cols 58 -->

![Settings today, paying customer, 1440 (full length)](../redesign/2026-12-06-capture/settings-paid-1440-light.png "hmm=128")
![Phone (top part)](../redesign/2026-12-06-capture/settings-paid-390-light.png "h=1900 hmm=128")

<!-- col -->

### What's wrong

- **"Build engine" comes first,** but there is nothing to set: "Built in. There is nothing to set up."
- **Credits, the reason people open Settings, start at y = 690.** Add credits, auto-recharge, billing and history are four cards inside the Credits card.
- **The Save buttons** are pale blue before any change and look almost on.
- **Text walls:** each block opens with two or three lines of rules.
- **The credit history** has no heading and sits at the very bottom.
- **The column** starts to the right of the page title (x = 395 against x = 280).

### What changes

- **Three tabs:** Credits and billing · Builds · Account. Credits first.
- **Rows with the label and one line of help on the left,** the control on the right. Long rules move behind "How credits work".
- **Auto-recharge reads as a sentence:** "When free credit drops below $10, refill to $50." Save appears only after a change.
- **History becomes a real table** with a heading and the build names.

<!-- /cols -->

<!-- pagebreak -->

![After: Settings, Credits and billing tab (sketch)](../redesign/wireframes/wf-settings.png "hmm=145")

## 8 · Credits and the payment flow

<!-- cols 58 -->

![The credits menu today, 1440](../redesign/2026-12-06-capture/credits-menu-1440-light.png "hmm=62")
![Phone](../redesign/2026-12-06-capture/credits-menu-390-light.png "hmm=62")

![Add credits inside the menu, 1440](../redesign/2026-12-06-capture/credits-menu-add-credits-1440-light.png "hmm=62")
![Local test pay page (stand-in)](../redesign/2026-12-06-capture/pay-test-checkout-1440-light.png "hmm=62")

<!-- col -->

### What's wrong

- **The menu opens with five lines of rules** before "Add credits".
- **Add credits opens inside the same menu,** which grows to 760 px tall with a test-mode box, amounts, two consent boxes, the pay button and more rules.
- **The pay button is pale blue** until the first box is ticked. Nothing says why.
- **"$15.00 credits"** in the top bar is mono type and looks like code.
- The local pay page is a bare dev stand-in. That is fine: real customers see Stripe's page.

<!-- /cols -->

<!-- pagebreak -->

### Today: after paying, the Stripe pages, and Payment received

![Back from paying: a toast on Settings](../redesign/2026-12-06-capture/pay-return-credits-added-1440-light.png "hmm=56")
![Back with a build waiting](../redesign/2026-12-06-capture/pay-return-back-to-your-build-1440-light.png "hmm=56")
![Stripe test-mode checkout (pilot)](../redesign/2026-12-06-capture/ref-stripe-testmode-checkout-topup.jpg "hmm=56")

![Stripe test-mode subscribe page (pilot)](../redesign/2026-12-06-capture/ref-stripe-testmode-checkout-subscribe.jpg "hmm=54")
![Payment received (site, pilot)](../redesign/2026-12-06-capture/ref-stripe-testmode-payment-received.jpg "hmm=54")
![Subscribe when the checkout cannot start](../redesign/2026-12-06-capture/pay-subscribe-checkout-error-1440.png "hmm=54")

<!-- cols 50 -->

- **After paying,** you land on Settings with a small toast in the corner. The new balance is below the fold. "Back to your build" works well; keep it.
- **On Stripe's page** the seller name is "Ukiyo Productions", not Manasites, and the price shows in the payer's own currency first (BDT for the tester in Bangladesh).

<!-- col -->

- **Payment received** (after Subscribe) leads with "Back to pricing". The next step, the desktop app, has no button.
- **If the checkout cannot start,** the browser shows one line of plain text on a blank page (seen in the local demo).

<!-- /cols -->

<!-- pagebreak -->

![After: left, the short credits menu (opened from the rail); right, the Add credits dialog it opens; on phones, a bottom sheet (sketch)](../redesign/wireframes/wf-credits.png "hmm=104")

<!-- cols 50 -->

### What changes

- **The credits menu** shows the free amount, one line of balance and held credit, Add credits and History. The rules move behind "How credits work".
- **Add credits is a dialog** (a bottom sheet on phones): a thin test-mode strip, $10 / $25 / Other, the two boxes, then "Pay $10.00 by card".
- **Off means grey.** A turned-off button is grey with grey text, never pale blue.

<!-- col -->

- **Coming back** returns you to where you started. The rail shows the new balance with a lime "+$25.00", and one message offers the next step ("Resume Hearth and Wick").
- **Payment received** leads with the next step: "Download the desktop app". "Back to pricing" becomes a quiet link.
- **Checkout errors** get a branded page with "Try again" and a link back.
- **Stripe pages:** see decision card 9.

<!-- /cols -->

<!-- pagebreak -->

![After: back from paying, and Payment received (sketch)](../redesign/wireframes/wf-payment-return.png "hmm=84")

### Pricing → Subscribe on the landing page

![Pricing with Subscribe (pilot), 1440](../redesign/2026-12-06-capture/landing-pricing-pilot-1440.png "hmm=62")
![Phone](../redesign/2026-12-06-capture/landing-pricing-pilot-390.png "hmm=62")

- The pricing section already uses the new style (night, Sora, one blue). It needs only the branded checkout error page (above) and decision card 9.

## 9 · Sign in

![Sign in today, 1440 light](../redesign/2026-12-06-capture/signin-1440-light.png "hmm=62")
![Code step, 1440 dark](../redesign/2026-12-06-capture/signin-code-1440-dark.png "hmm=62")
![Phone](../redesign/2026-12-06-capture/signin-390-light.png "hmm=62")

<!-- cols 50 -->

### What's wrong

- **Two ways to the same thing:** Sign in / Create account tabs, plus "New here? Create an account" under the button.
- **The brand side** is a big "m." and a "MATCH" label, a leftover from an older name. It shows nothing about the product.
- The demo hint box is loud, but it shows only in the local demo.

<!-- col -->

### What changes

- **One form,** one link to switch ("New here? Create an account"), and "I have an invite code" as a link.
- **The brand side** uses the night colour, the promise in one line, and a real picture of the build workspace.
- **The code step** has six boxes; pasting a code fills them all.

<!-- /cols -->

<!-- pagebreak -->

![After: sign in (sketch)](../redesign/wireframes/wf-signin.png "hmm=145")

## 10 · Admin console (captured only; short plan)

![Admin: Home, Customers, a customer, Purchases (1440 light)](../redesign/report-build/contact-admin-4.png "hmm=88")

<!-- cols 50 -->

### What I saw (15 pages captured)

- The same frame as the dashboard, plus a tinted gradient band behind every page title.
- **Ten links in one "Admin" list,** then AI engine and Settings in a second group. Related pages (AI usage and AI engine) sit far apart.
- Many tables, each with its own filter row, chips and export button. They work, but they all look slightly different.
- The AI engine page names the providers, which is right for an owner-only page. Customer pages stay "AI engine".

<!-- col -->

### Plan (after the dashboard and payments)

1. **Swap the tokens:** the Admin console gets the new colours, type and components for free once step 0 is done.
2. **Group the rail:** Business (Overview, Customers, Builds, Purchases, Credit requests) · Access (Invites, Security, Activity) · Setup (Build stores, AI engine, AI usage, Settings). "Back to my builds" at the bottom.
3. **One table style:** sticky header, the filter chips above, numbers right-aligned in tabular figures.
4. **Remove the gradient band** behind titles.

<!-- /cols -->

<!-- pagebreak -->

![After: Admin with grouped navigation and one table style (sketch)](../redesign/wireframes/wf-admin.png "hmm=135")

## 11 · Build order for step 3

Rough effort in focused working days, including checks at 390 to 1440 wide in light and dark. Dashboard and payments first; Admin later.

| # | Work | Days |
|---|---|---|
| 0 | Foundations: one token layer (replaces the overlap of `matchmark.css` and `vivid.css`), buttons, tags, fields, tabs, meters, the new frame (rail with credits and account, phone top bar) | 2.5 |
| 1 | Builds list and first run, status chips, card pictures | 2 |
| 2 | Build workspace page: header, status strip, pages grid, activity column, next-step cards, "…" menu | 4.5 |
| 3 | Page view: slider compare, Still different in plain words, fix bar; Code tab restyle | 3 |
| 4 | Build workspace on phones: segmented tabs, bottom action bar | 1.5 |
| 5 | Credits menu, Add credits dialog and sheet, return states, Payment received, checkout error page, Manasites name on Stripe Checkout | 2.5 |
| 6 | Settings: tabs, label rows, auto-recharge sentence, history table | 2 |
| 7 | New build wizard: summary column, bottom bar, review facts, error states | 2.5 |
| 8 | Stores | 1 |
| 9 | Sign in | 0.5 |
| 10 | Dark mode pass, full width sweep, promo-ready screenshots | 1.5 |
| 11 | Later: Admin console (tokens, grouped rail, one table style) | 2.5 |

- **Dashboard and payments (0–10): about 23.5 days. Admin (11): about 2.5 days.**
- **The build chat** (phase 1 of its own plan, 4–6 days) starts after item 2, in the left column of the workspace. Nothing in items 3–10 has to move for it.
- **Order inside step 3:** 0 → 1 → 2 → 5 → 6 → 3 → 4 → 7 → 8 → 9 → 10. The money screens (5, 6) come early because the paid pilot uses them.
- The panel lab already has working code for layouts D and E (slider, page cards). Items 2–4 reuse it.

## 12 · Decision cards

Reply **"OK all"** to take every default. To change one, reply with its number and your choice.

<!-- cols 50 -->

> **1 · Build panel layout**
> Options: (a) a mix: E's status strip and page grid, D's slider compare and in-place differences; (b) D only; (c) E only.
> **Default: (a) the mix.** E reads at a glance and looks the most "pro tool"; D's compare is the best way to judge a page.

> **2 · Drawer or page for a build**
> Options: (a) a full page with its own address, the rail folds to icons; (b) keep a wider drawer.
> **Default: (a) a full page.** The build chat and the compare view need the room.

> **3 · The top bar**
> Options: (a) remove it on desktop, credits and account move to the rail; (b) keep a slimmer top bar.
> **Default: (a) remove it.** It frees 66 px and four pills.

> **4 · Dark mode colour**
> Options: (a) the landing page's night `#0E1016`; (b) keep today's `#15171F`.
> **Default: (a).** The site and the app look like one product in the promo.

> **5 · Lime value**
> Options: (a) `#D9F24A` from your brand notes; (b) keep `#D9F05B` from the app.
> **Default: (a).** The change is small and gives one lime everywhere.

<!-- col -->

> **6 · Fonts**
> Options: (a) keep Sora, Inter and DM Mono, with mono only for code and addresses; (b) try a new body font.
> **Default: (a) keep them.** They are already loaded and on brand.

> **7 · Pictures on build cards**
> Options: (a) use the "Is this your website?" picture; (b) keep icon tiles.
> **Default: (a).** This may need a small server change to keep the picture with the build (to check in step 3).

> **8 · Settings layout**
> Options: (a) three tabs: Credits and billing, Builds, Account; (b) one long page with the same sections.
> **Default: (a) three tabs.**

> **9 · Seller name on Stripe's pages**
> Today Stripe shows "Ukiyo Productions". Options: (a) show Manasites (name and logo) on Manasites checkouts; (b) leave it.
> **Default: (a),** set on each Manasites checkout (TODO.md already lists "Stripe Checkout branding per session"), so other checkouts on the shared Stripe account keep their own name. Step 3 first checks that the Stripe API version in use supports this. If it does not, you choose: change the account name in the Stripe dashboard, or leave it.

> **10 · When to do the Admin console**
> Options: (a) after the dashboard and payments, as a token swap plus grouped rail; (b) a full redesign now.
> **Default: (a).**

<!-- /cols -->

## 13 · What I could not capture, and why

- **Compare and Still different with data.** The local demo cannot run the match check (it needs a real Shopify store). I used the live screenshots from 29 Nov (`ref-live-…`) and the panel lab build-map fixtures (`fixture-buildmap-…`).
- **"Is this your website?" with a picture.** The preview did not finish in the local demo during this session. The screen showed "A preview is already running for your account" with no way out, so that error is captured instead. It is a real finding (section 5).
- **A theme-zip build that runs.** A zip build needs a free build store; the demo has none, so it waits ("Waiting for a free build slot"). The waiting state is captured.
- **A build while it runs.** I started one demo store build (Fern & Fable) on the scripted stand-in: no AI engine, no Shopify. It stopped as a draft at once, with the message shown in section 4. So the panel while it builds, checks and fixes is not captured live. The panel lab pictures (`fixture-buildmap-…`, sample data) show the build map in those states.
- **Subscribe checkout and Payment received after Subscribe.** The demo's fake Stripe cannot open a subscription page (the Cloud accepts only an https Stripe page there). I used today's real Stripe test-mode pictures from the pilot (`ref-stripe-…`).
- **Production-only states:** a real store connection test, Run check and Fix differences (both turned off before a check in the demo), and a build stopped at its budget (see the 29 Nov `real-panel-budget-stop` pictures).
- **What I did not do:** no real build, no AI engine call, no Shopify store, no Stripe live mode, no deploy, no app code change. Test credits on the demo accounts came from the local fake Stripe only.

### How the pictures were taken

- `npm run hosted:dev` with the fake Stripe, and the landing page on `npm run site:dev`.
- Headless Chrome over CDP (no Playwright, no downloads): `_deliverables/redesign/scripts/capture.mjs`. Every picture is listed with its page and state in `index.json`.
- File names: `<page>-<state>-<width>-<theme>.png`. Reference pictures start with `ref-`. The sketches are in `_deliverables/redesign/wireframes/` (source: `boards.src.html`).

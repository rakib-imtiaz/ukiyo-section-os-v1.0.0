# Interaction verification — iteration 1

React (truth): https://egypteclipse.kimi.page
Shopify (clone): https://manasites-build-2.myshopify.com

> Scoring note: parity = tested-equivalent / tested-total. Commerce/destructive controls
> (add-to-cart, buy, checkout, subscribe, form submits) are never clicked — they are verified
> statically ("Static" column) and count as tested. Header/footer controls are clicked once and
> the result is reused on every page ("Reused"); pages that share a template reuse the first
> page's results and click at most 3 controls of their own. Controls not clicked are
> untested and EXCLUDED from the score (reported as coverage_gap).

**Interaction parity: 83.5%** (217/260 tested elements behave the same; 2 untested, excluded)

| Route | Elements (R) | Tested | Same | Static | Missing | Different | Clicked | Reused | Untested | Seconds |
|---|---|---|---|---|---|---|---|---|---|---|
| / | 53 | 51 | 35 | 0 | 16 | 0 | 2 | 0 | 2 | 110 |
| /contact | 32 | 32 | 27 | 0 | 3 | 2 | 4 | 1 | 0 | 35 |
| /faq | 32 | 32 | 28 | 0 | 4 | 0 | 6 | 1 | 0 | 48 |
| /giveaway-rules | 29 | 29 | 26 | 0 | 3 | 0 | 4 | 1 | 0 | 38 |
| /pathways | 29 | 29 | 25 | 0 | 4 | 0 | 3 | 1 | 0 | 27 |
| /pathways/gathering | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7 |
| /pathways/giza | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6 |
| /pathways/lions-gate | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7 |
| /pathways/marsam | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 7 |
| /pathways/nile-cruise | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6 |
| /pathways/omda | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6 |
| /terms-and-conditions | 29 | 29 | 25 | 0 | 4 | 0 | 3 | 1 | 0 | 26 |
| /totality | 29 | 29 | 25 | 0 | 4 | 0 | 3 | 1 | 0 | 28 |
| /trilogy | 29 | 29 | 26 | 0 | 3 | 0 | 4 | 1 | 0 | 31 |

## Behavioral differences (22)

- **[missing_interaction]** `/` Missing on Shopify: button "Go to the nile" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Go to giza plateau" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Go to karnak" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Go to luxor temple" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "Go to giza · sunset" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "01The NileDawn departure" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "02The SphinxGiza Plateau" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "03KarnakLuxor" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "04The tombValley of the Kings" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "05The hallAncient Thebes" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "06TorchlightBelow the plateau" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "07CairoGolden hour" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: button "08The pyramidsFinal approach" (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/` Missing on Shopify: a "https://egypteclipse.com/isis" (footer) — on every page
  React link -> https://egypteclipse.com/isis
- **[missing_interaction]** `/` Missing on Shopify: a "Shared by Isis Indriya" (footer) — on every page
  React link -> https://egypteclipse.com/isis
- **[missing_interaction]** `/` Missing on Shopify: a "EGYPTECLIPSE.COM/ISIS" (footer) — on every page
  React link -> https://egypteclipse.com/isis
- **[interaction_noop]** `/contact` "Can I apply as an ambassador?" behaves differently
  React: toggles expanded state · Shopify: no visible effect
- **[interaction_noop]** `/contact` "What is the application deposit?" behaves differently
  React: toggles expanded state · Shopify: no visible effect
- **[missing_interaction]** `/faq` Missing on Shopify: button "Open infographic: Everything, at a glance." (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/pathways` Missing on Shopify: button "Open infographic: Six ways in. One shared centre." (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/terms-and-conditions` Missing on Shopify: button "Open infographic: The essentials, before you book." (main)
  Interactive element absent from the clone.
- **[missing_interaction]** `/totality` Missing on Shopify: button "Open infographic: Six minutes the sky will not repeat." (main)
  Interactive element absent from the clone.

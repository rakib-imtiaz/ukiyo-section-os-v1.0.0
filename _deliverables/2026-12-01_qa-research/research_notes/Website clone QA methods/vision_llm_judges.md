# Vision-language models and AI QA agents as judges for React-vs-Shopify visual comparison

Research date: 2026-12-01. Scope: how well vision LLMs judge two web screenshots, what it costs, how to prompt them, privacy options, and which AI QA tools already do this. Items older than 2025 are marked "(older)".

## 1. Accuracy and consistency of vision LLMs at comparing two UI screenshots

### Takeaway
Vision LLMs are useful but not reliable as sole judges. On the task closest to ours (two renders of the same page, cross-browser), a zero-shot model reached only 42% accuracy, and a "thinking" or fine-tuned model reached 77–79%. Known weak points are exactly the ones a clone check needs: small text, font style, size comparisons, exact positions, and hallucinated spacing differences. Colour identity is a relative strength. So the LLM should confirm and describe differences that a deterministic step has already found. It should not search for them alone.

### Cited Findings

**Closest analogue: two renders of the same page**
- XBIDetective (ICSE 2026 SEIP track, arXiv Dec 2025) takes full-page screenshots of one site in Chrome and Firefox, crops them to the same size, and asks a multi-image VLM (Gemini 2.0 Flash) to find cross-browser inconsistencies (XBIs). Dataset: 1,052 Bugzilla/WebCompat reports; 243 sites with an XBI, 538 identical. — [XBIDetective, arXiv 2512.15804](https://arxiv.org/html/2512.15804v1); [ICSE 2026 listing](https://conf.researchr.org/details/icse-2026/icse-2026-software-engineering-in-practice/38/XBIDetective-Leveraging-Vision-Language-Models-for-Identifying-Cross-Browser-Visual-)
- XBI detection accuracy / precision / recall: base model 42% / 57% / 54%; "thinking" model 77% / 69% / 48%; fine-tuned model (88 training reports) 79% / 72% / 59%. If "minor visual" and "no XBI" are merged, thinking and fine-tuned both reach 85%. — [XBIDetective](https://arxiv.org/html/2512.15804v1)
- XBIDetective needed separate pre-stages for ads and dynamic content (5 screenshots 1 s apart, overlaid). Without the ad stage, accuracy fell from 77% to 68% (thinking) and 79% to 76% (fine-tuned). — [XBIDetective](https://arxiv.org/html/2512.15804v1)
- XBIDetective false negatives (thinking model): layout differences 34, pop-ups 24, dynamic elements 15, images not rendering 13. Fine-tuned model missed font discrepancies 13 times. The thinking model hallucinated spacing inconsistencies 5 times. The thinking model's text output matched 92% of labelled XBIs for localisation. — [XBIDetective](https://arxiv.org/html/2512.15804v1)
- Note: the XBIDetective introduction quotes 77%/79% "precision", but its Table 2 gives 69%/72%; 77%/79% are accuracy figures. — [XBIDetective](https://arxiv.org/html/2512.15804v1)

**Snapshot-diff triage with a small open model**
- LLMShot (arXiv Jul 2025) sends a reference image, a failing image and a pixel-diff image to Gemma3 (Ollama, temperature 0.1) and asks for JSON root-cause labels. On 17 iOS snapshot cases: Gemma3-4B recall 78.95%, precision 57.69%, F1 66.67%; Gemma3-12B recall 84.21%, precision 66.67%, F1 74.42%. — [LLMShot, arXiv 2507.10062](https://arxiv.org/html/2507.10062v1)
- LLMShot: prompt-based "ignore these regions" instructions failed. With an ignore list, the 4B model's F1 dropped to 13.79–16.67% and it obeyed the ignore instruction only 31–35% of the time. — [LLMShot](https://arxiv.org/html/2507.10062v1)

**Generic MLLM-as-judge studies**
- MLLM-as-a-Judge (ICML 2024, older): 11 MLLMs on 14 datasets. MLLMs align with humans in pair comparison but show notable discrepancies in scoring and batch ranking. The paper reports biases, hallucinations and inconsistent judgments. — [Chen et al., arXiv 2402.04788](https://arxiv.org/abs/2402.04788); [ICML proceedings](https://proceedings.mlr.press/v235/chen24h.html)
- A secondary summary of the same paper says GPT-4V had 67.5% majority consistency in pair comparison and that LLaVA and CogVLM showed position bias. This is not verified against the PDF. — [alphaXiv overview](https://alphaxiv.org/overview/2402.04788v3)
- "MLLM as a UI Judge" (Adobe, Oct 2025): 30 UIs, ~9,300 crowd responses. Pairwise accuracy vs humans: Claude 3.5 Sonnet 59.98%, GPT-4o 59.60%, Llama-3.2-11B 52.96%. Near-tie pairs were near chance; large-gap pairs reached ~90% (GPT-4o) and ~93% (Claude). Authors: "MLLMs should be seen as UI testing approximators, not replacements." This study judges subjective qualities, not differences, so relevance is indirect. The paper also has internal number inconsistencies (Section 5.1 vs Table 4). — [arXiv 2510.08783](https://arxiv.org/html/2510.08783v1)
- WebDevJudge (Oct 2025, v3 Mar 2026): LLM/MLLM/agent judges of paired web implementations show "a significant gap" to human experts. Causes named: failure to recognise functional equivalence, to verify feasibility, and to reduce bias. A search summary quoted a ~15% gap, but the abstract does not give a number. — [arXiv 2510.18560](https://arxiv.org/abs/2510.18560)
- ArtifactsBench (Tencent, Jul 2025): a checklist-guided MLLM judge (Gemini-2.5-Pro or Qwen2.5-VL-72B) scores 3 screenshots per artifact against 10-dimension checklists. Reported results: 94.4% ranking consistency with WebDev Arena and up to 90.95% pairwise agreement with human experts. Adding execution screenshots significantly improved agreement. These are the authors' own figures. — [arXiv 2507.04952](https://arxiv.org/html/2507.04952v2); [GitHub](https://github.com/Tencent-Hunyuan/ArtifactsBenchmark)
- WebVR (2026): an MLLM judge scoring rendered videos against reference videos reports 96% agreement with human preferences (from a search summary; not read in full). — [arXiv 2603.13391](https://arxiv.org/pdf/2603.13391)

**Design2Code (2024, older) – human vs metric agreement**
- Design2Code compares generated pages to reference pages with CLIP similarity (text masked) plus fine-grained Block-Match, Text, Position and Color metrics. Annotators judged GPT-4V pages able to replace the reference in 49% of cases and better than the reference in 64%. — [Design2Code, arXiv 2403.03163](https://arxiv.org/pdf/2403.03163)
- Design2Code authors say human raters focus on "principal components" (high-level layout) and should not be trusted blindly as the oracle. They recommend both high-level similarity and low-level element metrics. A search summary reports correlations of 0.3461–0.7605 between the metrics and human judgments, with text similarity the exception; verify in Table 2. — [Design2Code](https://arxiv.org/pdf/2403.03163)

**Known failure modes (perception benchmarks)**
- Typography: "Reading ≠ Seeing" (FontBench, Mar 2026) tested 15 VLMs. They read text content well but misjudge typography. Color recognition is near-perfect, font-style detection is "universally poor", and model scale does not predict performance. LoRA fine-tuning on ~3,000 synthetic samples let a compact model beat the best closed model on font size. — [arXiv 2603.08497](https://arxiv.org/abs/2603.08497)
- Small targets: FineSightBench ("The Last Visible Pixel", Jun 2026) tested 18 VLMs (Qwen3-VL, InternVL3.5, Gemma-4, GPT-4o, Gemini-2.5-Flash) on 4–48 px targets. Perception saturates around 12 px. Size at 50% accuracy (RT50): Gemma-4-31B 7.3 px, Gemini-2.5-Flash 13.1 px. Size comparison and ordering tasks were the bottleneck: best 42.1% (size comparison) and 46.8% (chain ordering); most models scored below 20%. — [arXiv 2606.07861](https://www.alphaxiv.org/abs/2606.07861.md)
- FineSightBench hallucination at 4 px: Qwen3-VL-30B-A3B 20.9% (mostly refusals), Gemma-4-31B 13.4%, Gemini-2.5-Flash 6.7%, GPT-4o 0.3%. — [arXiv 2606.07861](https://www.alphaxiv.org/abs/2606.07861.md)
- Spot-the-difference: in a small probe, no tested MLLM found all 5 differences in any of 10 image pairs. — [Benchmarking Large and Small MLLMs, arXiv 2501.04150](https://arxiv.org/pdf/2501.04150)
- Newer difference benchmarks exist (OmniDiff, 12 change types; VDiff-Bench, 1,756 four-way questions with a "no difference" distractor; DiffCap-Bench, May 2026). I did not read their result tables. — [OmniDiff](https://arxiv.org/html/2503.11093v2); [VDiff-Bench](https://huggingface.co/papers/2609.06245); [DiffCap-Bench](https://arxiv.org/html/2605.04503v1)
- Colour: ColorBench (32 VLMs) says color understanding "has been largely neglected" by VLMs. This partly conflicts with FontBench's "near-perfect" colour result; the two likely test different things (named colour vs fine shade reasoning). I found no benchmark for near-identical hex shades. — [ColorBench, arXiv 2504.10514](https://arxiv.org/html/2504.10514v3)
- Claude docs: coordinate and localisation outputs are approximate; Claude can hallucinate on low-quality, rotated or very small images under 200 px; counts are approximate. — [Claude Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)
- OpenAI docs: models may struggle with small text, with graphs or text where colours or line styles (dashed, dotted) vary, and with tasks that need precise localisation. — [OpenAI images and vision guide](https://developers.openai.com/api/docs/guides/images-vision)

**Render-compare-revise loops (fixer use case)**
- ReLook (ACL 2026) uses a frozen Qwen2.5-VL-72B as a critic of rendered pages. VisRefiner (2026) trains on visual differences between rendered output and target. "Vision-Guided Iterative Refinement" (ICLR 2026) reports that iterative VLM critiques improved visual fidelity across three code models. RRVF uses a visual comparison model as reward over several turns. — [ReLook](https://arxiv.org/html/2510.11498v1); [VisRefiner](https://arxiv.org/html/2602.05998v1); [Vision-Guided Iterative Refinement](https://arxiv.org/pdf/2604.05839); [RRVF](https://arxiv.org/pdf/2507.20766v3)

### Inferences
- The deterministic pipeline (band pairing, computed styles) should stay the primary detector. The LLM's job is to confirm, classify and describe flagged regions, and to catch things that metrics miss (wrong image, broken composition, missing decoration).
- Expect the LLM to miss font-family/style swaps and few-pixel offsets, and to sometimes invent spacing differences. Font family, font size, line height and exact spacing should come from computed styles, not from the image.
- Colour as a named property ("blue vs green button") is likely reliable. Near-identical shades (#1a1a1a vs #222) are not proven; check them with sampled pixel values or computed styles.
- A per-section crop at native scale keeps 16 px body text above the ~12 px perception floor. A full-page image shrunk 3× pushes it to ~5 px, below the floor.
- "Thinking" mode was the single largest zero-shot gain in XBIDetective (42% → 77%). Enabling extended or adaptive thinking on the judge is likely worth its extra output tokens.
- Ignore lists in the prompt are unreliable (LLMShot). Mask dynamic regions (carousels, timestamps, Shopify app widgets) in the image itself before sending.

### Gaps
- No published benchmark found for "same design, different code base" (React vs Liquid) comparison. XBIDetective (same code, different browser) is the closest.
- No published accuracy numbers found for current Claude 5.x, GPT-5.x or Gemini 3.x on screenshot-difference tasks. Most studies use 2024–2025 models.
- WebDevJudge per-setting numbers and the "~15% gap" were not confirmed from the full paper.
- No study found that measures run-to-run consistency (same input, repeated calls) for UI difference detection specifically.

## 2. Image token cost and cost per page

### Takeaway
The "width×height/750" rule is outdated for Claude. Claude now bills ⌈w/28⌉×⌈h/28⌉ visual tokens, and Claude 4.7+ models accept up to 2,576 px long edge and 4,784 tokens per image. A 1440×900 section crop costs 1,716 tokens. Comparing one section pair costs about $0.0007 on Haiku 5.5, about $0.013 on Sonnet 5.5 and about $0.027 on Opus 5.5. A full 1440 px page sent as one image is shrunk about 3× and wastes the money, so send section crops.

### Cited Findings

**Claude**
- Claude processes images in 28×28 px patches; cost = ⌈width/28⌉ × ⌈height/28⌉ visual tokens. — [Claude Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)
- Resolution tiers: "High-resolution" tier = Claude 4.7 and later models, max long edge 2,576 px, max 4,784 visual tokens. "Standard" tier = all other models, 1,568 px and 1,568 tokens. High resolution is automatic. — [Claude Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)
- Example costs from the docs: 1000×1000 = 1,296 tokens on both tiers; 1920×1080 = 2,691 tokens unresized on the high-res tier (1,560 tokens at 1456×819 on standard); 3840×2160 = 4,784 tokens at 2576×1449 on high-res. At Opus 5.5's $4/MTok, the 1000×1000 image costs about $5.18 per thousand images. — [Claude Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)
- High-resolution images can use up to ~3× more tokens than on standard-tier models; the docs advise downsampling when the extra fidelity is not needed. — [Claude Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)
- Claude resizes to the largest aspect-preserving size within both limits, and then pads to a multiple of 28 px on the bottom and right. For most screenshots the token limit decides the size, not the edge limit. — [Claude coordinates docs](https://platform.claude.com/docs/en/build-with-claude/vision-coordinates)
- Request limits: max 8000×8000 px per image; 100 images per request for 200k-context models, 600 for others; if a request has more than 20 images, a stricter per-image limit applies (stay at or below 3,000 px per side); 10 MB per image (base64) on the Claude API; 128 MB total request. — [Claude Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)
- Prices per MTok (input / output): Haiku 5.5 $0.10 / $0.50 for prompts up to 100,000 tokens ($0.50 / $2.50 above); Sonnet 5.5 $2 / $10; Opus 5.5 $4 / $20. Batch API = 50% off (Haiku 5.5 $0.05 / $0.25; Sonnet 5.5 $1 / $5; Opus 5.5 $2 / $10). — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)
- Prompt caching: 5-minute write = 1.25× input, 1-hour write = 2×, cache read = 0.05× on Sonnet 5.5 ($0.10/MTok) and Opus 5.5 ($0.20/MTok), 0.1× on other models (Haiku 5.5 $0.01/MTok). Caching discounts stack with Batch. — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)
- Minimum cacheable prefix: 512 tokens on Haiku 5.5, Sonnet 5.5 and Opus 5.5 (4,096 on Haiku 4.5). Images in user messages can be cached. A cache hit needs a 100% identical prefix including images up to the breakpoint; prefix order is tools → system → messages; max 4 breakpoints. — [Claude prompt caching docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- Claude 4.7+ models use a new tokenizer that produces ~30% more tokens for the same text (affects the text part of the prompt, not image patches). — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)
- Anthropic's browser-use toolset adds ~6,600 input tokens per request, and computer use adds ~4,500. — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)

**OpenAI GPT**
- Newer GPT models (gpt-5.2, 5.4, 5.5, 5.6, gpt-6-astra, gpt-4.1-mini) bill images in 32 px patches: patch_count = ⌈w/32⌉ × ⌈h/32⌉, times a multiplier (1.2 for gpt-5.2/5.4/5.5/5.6/6-astra; 1.62 for gpt-4.1-mini). — [OpenAI images and vision guide](https://developers.openai.com/api/docs/guides/images-vision)
- Patch budgets: "high" = 2,500 patches (2048 px max side for gpt-5.5); "original" on gpt-5.5 = 10,000 patches, 6000 px max side; gpt-5.5 "auto" follows "original". Images above 30,000 patches are rejected. — [OpenAI images and vision guide](https://developers.openai.com/api/docs/guides/images-vision)
- Older tile models (gpt-4o, gpt-4.1, gpt-5, gpt-5.1) use 512 px tiles: e.g. gpt-5.1 = 70 base + 140 per tile; gpt-4o = 85 + 170. — [OpenAI images and vision guide](https://developers.openai.com/api/docs/guides/images-vision)

**Google Gemini**
- Gemini 3 `media_resolution` caps tokens per image: low 280, medium 560, high 1,120 (also the default), ultra_high 2,240 (per item only, meant for uses such as computer use). — [Gemini media resolution docs](https://ai.google.dev/gemini-api/docs/media-resolution)
- Older rule: images with both sides ≤384 px cost 258 tokens; larger images are tiled into 768×768 tiles at 258 tokens each. Gemini accepts up to 3,600 images per request. — [Gemini image understanding docs](https://aistudio.google.com/docs/image-understanding)
- Paid-tier prices per MTok (input / output): gemini-3.1-flash-lite $0.25 / $1.50; gemini-3.5-flash-lite $0.30 / $2.50; gemini-3.8-flash $0.75 / $3.75 until Dec 31, 2026, then $1.50 / $7.50; gemini-3.1-pro-preview $2 / $12. Batch = 50% off. — [Gemini pricing](https://aistudio.google.com/docs/pricing)

**Reported real-world costs (blogs, low rigour)**
- A blog estimate: a two-image GPT-4o comparison uses ~2,000–3,000 image tokens plus 500–1,000 output tokens, about $0.02–0.04 per comparison (estimate, not measured). — [CallSphere blog](https://callsphere.ai/blog/visual-regression-testing-gpt-vision-ui-change-detection)
- A developer reported ~$0.011 per test step for a Qwen-VL-based test platform and ~$0.10 per step for browser-use with Claude, and cut costs by dropping vision for non-visual steps. — [DEV Community post](https://dev.to/xulingfeng/i-cut-my-ai-test-automation-cost-by-300x-by-ditching-vision-models-4go7)

### Inferences
My calculations from the formulas above. I assume Haiku 5.5, Sonnet 5.5 and Opus 5.5 are on the high-resolution tier because the docs say "Claude 4.7 and later models".

**Claude token counts (high-res tier)**
- 1440×900 section crop: 52 × 33 = **1,716 tokens**, no resize. (The old /750 rule gives 1,728, so it is still a close estimate.)
- 1440×2576 is the tallest crop at 1440 px wide that is not resized: 52 × 92 = **4,784 tokens**.
- 720×900 (half scale): 26 × 33 = **858 tokens**.
- Full page 1440×8000 in one image: the 2,576 px edge limit shrinks it to about 464×2576 (**~1,564 tokens**). That is a 0.32× scale, so 16 px body text becomes ~5 px, which is below the ~12 px perception floor in FineSightBench. Do not send full pages as one image.
- Side-by-side composite of two 1440×900 crops (2880×900): resized to 2576×805, **~2,668 tokens**, each half at 0.89× scale. Two separate images cost 3,432 tokens at full scale. The composite saves ~22% but loses some detail.

**Cost per section pair** (two 1440×900 images + ~800 text tokens in, ~500 JSON tokens out):
- Haiku 5.5: 4,232 × $0.10/M + 500 × $0.50/M ≈ **$0.0007**
- Sonnet 5.5: 4,232 × $2/M + 500 × $10/M ≈ **$0.013**
- Opus 5.5: 4,232 × $4/M + 500 × $20/M ≈ **$0.027**
- Gemini 3.1 Flash-Lite at default high (1,120 tokens per image): 3,040 × $0.25/M + 500 × $1.50/M ≈ **$0.0015**, but each image is capped at 1,120 tokens, which is fewer than Claude's 1,716 for the same crop.
- GPT-5.5 (1.2 multiplier): 1440×900 = 45 × 29 = 1,305 patches → **1,566 tokens per image**. I did not fetch OpenAI prices.

**Cost per page** (8 sections, all sent): Haiku ≈ $0.005, Sonnet ≈ $0.11, Opus ≈ $0.22. If a deterministic pre-filter flags only 2 of 8 sections, Sonnet ≈ $0.03 per page. A 3-vote majority multiplies the cost by 3.

**Prompt caching of the React side**: put the rubric (system) then the React crop first, with a `cache_control` breakpoint after the React image, then the Shopify crop. The React crop does not change across fixer iterations, so on Sonnet 5.5 the cached prefix (~2,500 tokens) costs ~$0.00025 per read instead of ~$0.005. That cuts input cost per iteration by about half. The cache lives 5 minutes (or 1 hour at 2× write), so it pays off only when re-checks happen soon after each other. Parallel majority-vote calls may not hit the cache if they start before the first write completes.

**Batch API** halves cost but is not ZDR-eligible (29-day retention; see question 4).

### Gaps
- I did not fetch current OpenAI per-token prices for gpt-5.x models, so GPT dollar costs are missing.
- No vendor confirmation found that Haiku 5.5 is on the high-resolution tier; it is inferred from "Claude 4.7 and later".
- No engineering blog found with measured (not estimated) per-page costs for section-pair LLM comparison in 2026.

## 3. Prompting techniques that give consistent, localised findings

### Takeaway
The strongest evidence supports: section crops at native scale, two labelled images (or a pixel-diff image as a third input), a fixed checklist rubric, JSON output with absolute pixel boxes, and masking of dynamic content before sending. Temperature control is no longer available on Claude 4.7+ models, so consistency must come from structure (checklists, schemas, majority vote) rather than temperature 0.

### Cited Findings
- **Label multiple images.** Claude docs: when sending several images, introduce each with a short text label ("Image 1:", "Image 2:") so the prompt and follow-ups can refer to them. — [Claude Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)
- **Ask for absolute pixel coordinates, not normalised ones.** Claude "works best with absolute pixel coordinates" and "does not work well" with 0–1000 normalised boxes. Use structured outputs with an `[x1, y1, x2, y2]` array per element. — [Claude coordinates docs](https://platform.claude.com/docs/en/build-with-claude/vision-coordinates)
- **Pre-resize so coordinates map 1:1.** Coordinates refer to the resized image. Pre-resize to the model's limits, or set `"transformations": {"oversized_image": "error"}` to reject any image the API would shrink. For fine targets, crop the region and offset returned coordinates by the crop origin. — [Claude coordinates docs](https://platform.claude.com/docs/en/build-with-claude/vision-coordinates)
- **Gemini uses the opposite convention**: boxes are `[ymin, xmin, ymax, xmax]` normalised to 0–1000; Gemini 2.5+ also returns segmentation masks. — [Gemini image understanding docs](https://aistudio.google.com/docs/image-understanding)
- **Checklists raise agreement.** ArtifactsBench scores screenshots against task-specific 10-dimension checklists and reports up to 90.95% pairwise agreement with experts; screenshots of the rendered result improved agreement. — [ArtifactsBench](https://arxiv.org/html/2507.04952v2)
- **Pair comparison beats absolute scoring.** MLLM-as-a-Judge found MLLMs align with humans in pair comparison but diverge in scoring and batch ranking. — [arXiv 2402.04788](https://arxiv.org/abs/2402.04788)
- **Repeated runs.** The "MLLM as a UI Judge" study used the median of 10 runs per item. — [arXiv 2510.08783](https://arxiv.org/html/2510.08783v1)
- **Temperature is gone on new Claude models.** Anthropic's API primer: on Claude 4.7 and later, `temperature` is deprecated and only its default value is accepted, even when thinking is off; temperature must be 1 or unset whenever thinking is on. Bug reports show 400 errors for non-default values on Opus 4.7 and Sonnet 5. — [Claude API primer](https://platform.claude.com/docs/en/claude_api_primer.md); [OpenRouter Claude 4.7 migration notes](https://openrouter.ai/docs/cookbook/evaluate-and-optimize/model-migrations/claude-4-7); [LiteLLM issue](https://github.com/BerriAI/litellm/issues/26444)
- A third-party blog claims API version 2026-10-21 removed temperature, top_p and top_k for all Claude models; I could not confirm this on Anthropic's pages. — [SmartScope blog](https://smartscope.blog/en/blog/claude-api-2026-10-21-fixing-temperature-removal-2026/)
- **Pixel-diff image as extra input.** LLMShot sends reference, candidate and the pixel-level diff image together with a category list and gets 79–84% recall from 4B–12B open models. — [LLMShot](https://arxiv.org/html/2507.10062v1)
- **Prompt "ignore" lists fail.** LLMShot's ignore instructions were followed only 31–35% of the time. — [LLMShot](https://arxiv.org/html/2507.10062v1)
- **Pre-stages for noise.** XBIDetective runs ad detection and dynamic-element detection (5 frames 1 s apart) before the difference stage; removing those stages cut accuracy by up to 9 points. — [XBIDetective](https://arxiv.org/html/2512.15804v1)
- **Set-of-Mark overlays (2023, older).** Overlaying numbered marks on segmented regions significantly improved GPT-4V grounding; zero-shot GPT-4V + SoM beat a fully fine-tuned model on RefCOCOg. Community projects apply it to web and mobile UI agents. — [Set-of-Mark, arXiv 2310.11441](https://arxiv.org/abs/2310.11441)
- **DOM plus screenshot.** Momentic's AI checks evaluate the DOM, the accessibility tree and a viewport screenshot together, and offer a separate vision-only model for visual attributes. OLLM (Android) uses one text prompt for logic errors (layout text) and one screenshot prompt for display errors. — [Momentic AI check docs](https://momentic.ai/docs/steps/ai-check); [OLLM, arXiv 2407.19053](https://arxiv.org/pdf/2407.19053)
- **Image quality.** Claude docs warn that heavy JPEG compression makes text hard to read and that resizing can make text less legible; crop or pre-resize instead. — [Claude Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)

### Inferences
A low-cost pipeline that fits the evidence:
1. Pair bands deterministically (current step). Compute a cheap pixel diff per band pair (pixelmatch/SSIM) and compare computed styles. Send only bands whose diff score or style delta crosses a threshold.
2. Crop each flagged band at native 1440 px width, at most 2,576 px tall. Mask known dynamic regions (carousels, timestamps, app embeds) with a flat fill in both images.
3. Send "Image 1: React reference", "Image 2: Shopify clone" and optionally "Image 3: pixel diff mask". Add a short JSON of the computed-style deltas that the deterministic step found (font-family, font-size, colour hex, margins). The LLM then explains and locates the deltas instead of searching blind.
4. Ask for a fixed JSON schema (structured outputs): `[{category: colour|font|spacing|image|layout|missing|extra, element, react_box:[x1,y1,x2,y2], shopify_box:[...], description, severity, confidence}]`. Give a fixed checklist of categories so every run covers the same ground.
5. Accept a finding only if it is backed by a deterministic delta, or if 2 of 3 runs report it. Use Haiku 5.5 for the first pass and send only disputed or high-severity sections to Sonnet 5.5.
6. Enable thinking on the judge for hard sections (largest single gain in XBIDetective), but keep it off for the cheap Haiku first pass.
- Side-by-side composites save ~22% of tokens, but two separate labelled images keep native scale and make coordinates easier to map back. Separate images look like the better default for localised findings.
- A grid overlay (numbered cells) is a cheap way to make "where" answers stable without precise boxes. This follows from Set-of-Mark, but I found no study of grids on screenshot diffs.

### Gaps
- No study found that directly compares side-by-side composite vs two separate images vs diff overlays for UI difference detection.
- No measured data on how much a computed-style JSON in the prompt improves LLM localisation accuracy.
- No data found on run-to-run variance of Claude 5.x at default temperature for this task.

## 4. Privacy: zero data retention and self-hosted vision models

### Takeaway
Claude's Messages API (with inline images), prompt caching and structured outputs are eligible for Anthropic's Legacy ZDR, which is enabled on request through sales. The Batch API and Files API are not ZDR-eligible. OpenAI and Vertex AI also offer ZDR by approval or configuration. Self-hosting is possible with Qwen3-VL in llama.cpp on a ~6 GB GPU, but small open models hallucinate more on tiny details and no CPU speed data was found.

### Cited Findings
**Anthropic**
- Under Legacy ZDR, Anthropic does not store prompts or responses at rest after the response is returned. ZDR is enabled per organisation by request to the sales team. Organisations with ZDR cannot call the API directly from a browser (CORS rejected). — [Claude API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)
- ZDR-eligible: Messages API, token counting, prompt caching (KV cache held in memory only for the TTL), computer use and browser use tools (client-side), structured outputs ("qualified": only the JSON schema is cached for up to 24 hours). — [Claude API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)
- Not ZDR-eligible: Batch API (29-day retention), Files API (kept until deleted), code execution (up to 30 days), MCP connector, Managed Agents, Console/playground. — [Claude API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)
- Fable 5.x and Mythos 5.x models require 30-day retention and are not available under Legacy ZDR unless expressly authorised. Content flagged by trust-and-safety systems may be kept up to 2 years even under ZDR. — [Claude API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)
- The page also says conversation content "is not retained by default", except for Covered Models (30-day); standard commercial retention is documented separately. — [Claude API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)

**OpenAI and Google**
- OpenAI ZDR requires approval via sales. Images flagged for potential CSAM are retained for review even in ZDR deployments. — [OpenAI "Your data" guide](https://developers.openai.com/api/docs/guides/your-data)
- Vertex AI (Gemini) ZDR requires disabling the default in-memory data caching per project, requesting an exception from abuse-monitoring prompt logging, and not using Grounding with Google Search. — [Vertex AI zero data retention](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/vertex-ai-zero-data-retention)
- Gemini API free-tier data is used to improve Google products; the paid tier is not. — [Gemini pricing](https://aistudio.google.com/docs/pricing)

**Self-hosted open models**
- Qwen3-VL GGUF models run in llama.cpp since 30 Oct 2025 (vision via a separate mmproj file); command example: `llama-server -hf Qwen/Qwen3-VL-8B-Instruct-GGUF:Q4_K_M`. — [Unsloth Qwen3-VL guide](https://unsloth.ai/docs/models/tutorials/qwen3-how-to-run-and-fine-tune/qwen3-vl-how-to-run-and-fine-tune); [Hugging Face GGUF repo](https://huggingface.co/Qwen/Qwen3-VL-8B-Instruct-GGUF/tree/main)
- VRAM estimates for Qwen3-VL-8B (third-party, not measured): ~5.9 GB at Q4_K_M; ~18 GB at FP16 and ~4.5 GB at INT4 per a GPU-rental vendor. Generation speed ~112 tok/s on an RTX 4090 at Q4_K_M (aggregator, ±20%). — [llmrun.dev](https://llmrun.dev/model/qwen-qwen3-vl-8b-thinking); [Spheron GPU guide](https://www.spheron.network/tools/gpu-recommender/Qwen/Qwen3-VL-8B-Instruct-GGUF/)
- Qwen3-VL sizes: 2B, 4B, 8B, 30B-A3B, 32B, 235B. ScreenSpot-Pro (GUI grounding) scores vary by paper: e.g. 8B 49.9% vs 56.9%, 32B 54.9% vs 55.7%, showing large protocol effects. — [Chain-of-Ground, arXiv 2512.01979](https://arxiv.org/pdf/2512.01979); [GUI-AIMA, arXiv 2511.00810](https://arxiv.org/pdf/2511.00810)
- In FineSightBench, open models (Gemma-4-31B, Qwen3-VL, InternVL3.5) matched or beat GPT-4o and Gemini-2.5-Flash on small-target perception, but Qwen3-VL-30B-A3B had a 20.9% hallucination/refusal rate at 4 px. — [arXiv 2606.07861](https://www.alphaxiv.org/abs/2606.07861.md)
- Small open models work for snapshot triage: Gemma3-12B reached 84% recall / 67% precision in LLMShot (local via Ollama). — [LLMShot](https://arxiv.org/html/2507.10062v1)
- Research critics use large open models: ArtifactsBench uses Qwen2.5-VL-72B as an alternative referee; ReLook uses Qwen2.5-VL-72B as critic. — [ArtifactsBench](https://arxiv.org/html/2507.04952v2); [ReLook](https://arxiv.org/html/2510.11498v1)

### Inferences
- If the client screenshots are sensitive, use the Claude Messages API with inline base64 images under ZDR, with prompt caching. Do not use the Batch API or Files API for those images.
- At Haiku 5.5 prices (~$0.0007 per section pair), API cost is very low. Self-hosting only makes sense for privacy, not for cost, unless volume is very large.
- An 8B Qwen3-VL on a consumer GPU is a plausible local first-pass filter. It should not be the final judge, given the hallucination rates and the open-model accuracy gap in XBIDetective-style tasks. (72B-class critics need multi-GPU or large-VRAM hardware; this is my estimate, not sourced.)

### Gaps
- No CPU-only speed numbers found for Qwen3-VL image prompt processing (time to encode a 1440×900 screenshot on CPU).
- No measured accuracy found for Qwen3-VL or InternVL on UI screenshot-pair difference tasks. Molmo was not covered by any source I found.
- I did not confirm whether OpenAI's ZDR covers all image input endpoints; the relevant section text was cut off.

## 5. AI QA and testing tools that compare UIs

### Takeaway
No commercial tool found is built for cross-implementation comparison (React site vs a separate Shopify site). Most tools compare one app against its own earlier baseline. Applitools comes closest: its baselines are keyed by test name and environment, and it has a documented cross-environment mode that uses the Layout match level. Its paid plans start at about $667/month. A custom Claude pipeline with section crops costs cents per page, so building it in-house looks cheaper for this use case.

### Cited Findings
**Applitools (Eyes / Visual AI / Autonomous)**
- Starter plan: $667/month billed annually, with 100,000 component checkpoints or 1,000 page checkpoints. It includes Visual AI, a Visual AI MCP server, Figma/Storybook integrations, cross-browser testing and "Automated maintenance & RCA". Professional (from 150 active pages) and Enterprise (from 350 active pages) are custom-priced. A free trial exists; no free tier is listed. — [Applitools platform pricing](https://applitools.com/platform-pricing/)
- Cross-environment testing: set a Baseline Environment Name to check runs on different OS/browser/viewport against one shared baseline. Applitools says cross-environment tests "should only be done with the Layout match level". When the environments differ, you cannot update baseline steps or define ignore/match-level regions. — [Applitools cross-environment docs](https://applitools.com/docs/eyes/concepts/test-execution/cross-environment-testing); [Applitools help article](https://help.applitools.com/hc/en-us/articles/360006914692-Cross-Environment-Testing)
- Third-party sources disagree on Applitools pricing structure ("Test Units" vs page checkpoints) and say no public rate card exists for higher tiers. — [Bug0 Applitools pricing](https://bug0.com/knowledge-base/applitools-pricing); [Argos comparison](https://argos-ci.com/blog/applitools-alternatives)

**Meticulous**
- Records real sessions with a script tag, then replays selected sessions on a PR's base and head commits with recorded network responses (no live backend). Takes screenshots at key points and reports visual diffs with DOM, network and timeline data. Chromium only, frontend only. Has a CLI, MCP server and agent skills. — [Meticulous architecture docs](https://app.meticulous.ai/docs/concepts/architecture-overview); [Meticulous how it works](https://meticulous.ai/how-it-works); [Meticulous skills](https://skills.sh/alwaysmeticulous/skills/meticulous-simulate-and-diff)
- Pricing is quote-only. — [aipricing.guru index](https://www.aipricing.guru/ai-qa-agentic-test-automation-pricing-index/)

**Momentic**
- AI checks evaluate DOM, accessibility tree and a viewport screenshot; users can choose a vision-only model for visual attributes; `assertVisually` reasons over the screenshot alone. Visual regression compares screenshots to baselines with AI diffing that ignores noise such as timestamps. — [Momentic AI check](https://momentic.ai/docs/steps/ai-check); [Momentic assertions](https://momentic.ai/docs/platform/assertions)
- Pricing: free with $50 of usage per month; Scale $500/month; Enterprise by quote. A third party estimates $9,000–18,000/year. — [Momentic pricing](https://momentic.ai/pricing); [wetheflywheel comparison](https://wetheflywheel.com/en/comparisons/qa-wolf-vs-momentic-vs-testrigor/)

**QA Wolf**
- Sold as managed "Coverage as a Service" on quote. Third-party estimates conflict: ~$8,000/month for ~200 tests, ~$40–44 per test per month, or a $90,000/year minimum. — [rework.com ranking](https://resources.rework.com/tools/ai-agents/best-ai-agents-for-qa-testing-2026); [stackpick QA Wolf](https://www.stackpick.net/alternatives/qa-wolf/); [wetheflywheel comparison](https://wetheflywheel.com/en/comparisons/qa-wolf-vs-momentic-vs-testrigor/)

**Octomind**
- Appears to have shut down: third-party sites reported octomind.dev did not resolve in DNS on 4 Oct and 20 Oct 2026. Not fully confirmed. — [quashbugs Octomind alternatives](https://quashbugs.com/blog/octomind-alternatives); [stackpick Octomind](https://stackpick.net/alternatives/octomind/)

**testRigor**
- Lists visual testing among its services; I found no documentation on how its visual comparison works. — [search result summary via wetheflywheel](https://wetheflywheel.com/en/comparisons/qa-wolf-vs-momentic-vs-testrigor/)

**Traditional pixel-diff services (for cost reference)**
- Argos: free up to 5,000 screenshots/month, then $100/month flat. Percy Pro: $100/month with 35,000 screenshots, then $0.004 per extra (from Argos's own comparison blog; verify). — [Argos blog](https://argos-ci.com/blog/best-visual-regression-testing-tools)

**Computer-use / browser agents for QA**
- Anthropic's browser-use toolset adds ~6,600 input tokens per request and the computer-use toolset ~4,500, plus image tokens for each screenshot. — [Claude pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)
- One developer measured ~$0.10 per step for browser-use with Claude vs ~$0.011 per step for a Qwen-VL platform. — [DEV Community post](https://dev.to/xulingfeng/i-cut-my-ai-test-automation-cost-by-300x-by-ditching-vision-models-4go7)

### Inferences
- **Fit for cross-implementation comparison:**
  - Applitools: partial fit. Running the React site first and the Shopify site second under the same app and test names should make the React screenshots the baseline. This is my inference from how baselines are keyed; I did not find docs that describe this exact use. Layout match level ignores colour and content changes, so it would miss colour and font differences, which are a core part of our check.
  - Meticulous: poor fit. It replays recorded sessions against two commits of the same codebase with mocked network calls; a Liquid theme is a different app.
  - Momentic: partial fit. Natural-language AI checks could assert "matches the reference" per step, but baselines are per test, not cross-site.
  - QA Wolf: managed service, too costly for per-page clone checks.
  - Octomind: likely unavailable.
- Agentic browser QA (computer use, Browser Use) costs about 10× more per step than a direct API call, because of toolset overhead and repeated screenshots. Use it for click-effect checks only, not for static visual comparison.
- A custom pipeline (Playwright crops → pixel/style pre-filter → Haiku 5.5 first pass → Sonnet 5.5 for disputed sections) should cost well under $0.05 per page. That is far below Applitools' ~$0.67 per page checkpoint on Starter ($667/month ÷ 1,000 pages).

### Gaps
- Checksum and Reflect (SmartBear) were not researched; no data on them here.
- No public Meticulous pricing found.
- No vendor docs found that describe comparing two different sites (different URLs, different code) as a supported workflow in any of these tools.

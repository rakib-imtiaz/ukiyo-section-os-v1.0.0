# Design-to-code and screenshot-to-code evaluation metrics (state as of 2026-12-01)

Scope: how academic and industry benchmarks decide whether generated web code matches a reference page. For each metric: how it is computed, how blocks are matched, agreement with humans, weaknesses, and reusable code. Context for the reader: our check pairs page "bands" by text similarity and scores presence 50% + text 30% + clicks 20%. Screenshots are not scored.

Dating note: Design2Code, Pix2Code, WebSight, Web2Code, WebCode2M/Vision2UI, Sketch2Code, Interaction2Code and Image2Struct are 2017–2024 work (older). DesignBench, FullFront, WebGen-Bench, ArtifactsBench, WebRenderBench, UI2Code^N and WebDevJudge are 2025 work. UIBenchKit and the "Beyond NL2Code" survey are 2026 work.

## Q1. Design2Code (Si et al., 2024): exact metric definitions, block detection and matching, weights, code, licence

### Takeaway
Design2Code (March 2024, older) is still the reference method. It finds text blocks by re-colouring text in the HTML (not OCR), matches blocks with the Jonker-Volgenant (Hungarian-type) assignment on text similarity, and then scores Block-Match, Text, Position, Text colour (CIEDE2000) and CLIP. It reports the five scores separately and gives no official single weighted score. Human-preference regression gives the largest weights to Position and Block-Match, and a negative weight to Text.

### Cited Findings
- Text-block detection does not use OCR, because the authors say OCR gives "noisy outputs". They re-colour each text segment in the HTML with a different colour, take two extra screenshots, and track pixel colours to get each segment's bounding box in both the reference and generated screenshots (Appendix C). — [Design2Code paper, arXiv 2403.03163](https://arxiv.org/html/2403.03163)
- Matching uses the Jonker-Volgenant algorithm (SciPy `linear_sum_assignment`). The cost matrix is the negative text similarity. Pairs with sequence similarity below 0.5 are ignored. The method tries to merge neighbouring text blocks to find a better match, but it cannot merge non-contiguous blocks, so granularity mismatches remain. — [Design2Code paper](https://arxiv.org/html/2403.03163)
- Block-Match: for each matched pair, the score is (S(r_p) + S(g_q)) divided by (sum of sizes of all matched blocks + sizes of all unmatched blocks in both screenshots), where S is block size (area). The page score is the sum over matched pairs. Missing and hallucinated blocks both make the denominator larger and lower the score. — [Design2Code paper](https://arxiv.org/html/2403.03163)
- Text: character-level Sørensen-Dice similarity (2 × overlapping characters / total characters), averaged over matched pairs. — [Design2Code paper](https://arxiv.org/html/2403.03163)
- Position: sim_pos = 1 − max(|x_q − x_p|, |y_q − y_p|) on normalized block centres in [0, 1], averaged over matched pairs. — [Design2Code paper](https://arxiv.org/html/2403.03163)
- Colour: CIEDE2000 perceptual difference between text colours of matched blocks, averaged over pairs. The paper text does not say how ΔE is mapped to a [0, 1] similarity. — [Design2Code paper](https://arxiv.org/html/2403.03163)
- CLIP: cosine similarity of CLIP ViT-B/32 embeddings of the two full screenshots, resized to squares. Detected text boxes are masked with OpenCV Telea inpainting before embedding, so CLIP scores non-text visuals. — [Design2Code paper](https://arxiv.org/html/2403.03163)
- No official weighted aggregate exists. A "simulated win rate" regression (Appendix G, Table 6, text removed) has coefficients: const 0.5540, Block-Match 0.6238, Position 0.7504, Color 0.3443, CLIP 0.4630. — [Design2Code paper](https://arxiv.org/html/2403.03163)
- Human-preference regression (Table 2): logistic regression on 435 pairwise Win/Lose judgments reaches 79.9% test accuracy. Coefficients: Block-Match 0.7429 (p = 0.000), Text −0.3541 (p = 0.021), Position 0.7605 (p = 0.000), Color 0.3461 (p = 0.001), CLIP 0.4929 (p = 0.000). The authors explain the negative text weight: humans focus on high-level layout and colour, not detailed content. — [Design2Code paper](https://arxiv.org/html/2403.03163)
- Model-level agreement: simulated vs annotated win rates across 10 models give Pearson r = 0.975 and Kendall τ = 0.931 (Table 8). This is model-level, not page-level. — [Design2Code paper](https://arxiv.org/html/2403.03163)
- Human agreement among annotators is moderate: Fleiss' kappa 0.46 (pairwise), 0.32 ("can replace the original"), 0.26 ("which is better"). The paper gives inconsistent annotator counts ("55" in Section 4.2 vs 5 elsewhere). — [Design2Code paper](https://arxiv.org/html/2403.03163)
- Weaknesses the paper states: block matching is imperfect when block granularity differs; merging ignores non-contiguous blocks; no evaluation of interactivity or dynamic behaviour. — [Design2Code paper](https://arxiv.org/html/2403.03163)
- Code: repo NoviScl/Design2Code. Entry point `metrics/multi_processing_eval.py` (set `test_dirs` near line 54). Needs Python 3.11, `pip install -e .`, and `playwright install` (screenshots and evaluation both use Playwright browsers). Full test set takes up to about one hour per model. Output is per-file metric lists plus averages. — [NoviScl/Design2Code](https://github.com/NoviScl/Design2Code)
- Licence: code is MIT (`CODE_LICENSE`), but the README says "The data, code and model checkpoint are intended and licensed for research use only." Data is built on C4 under ODC-By (`DATA_LICENSE`). Design2Code-HARD adds 80 harder pages from GitHub Pages. — [NoviScl/Design2Code](https://github.com/NoviScl/Design2Code)

### Inferences
- The MIT code licence conflicts with the "research use only" README line. Before we copy code, the safest path is to re-implement the formulas (they are short and public) rather than vendor the repo.
- The re-colour trick exists because Design2Code only had screenshots plus HTML. We have live DOMs for both the React site and the Liquid theme. So we can get text-node boxes, computed colour, font size and weight directly from Playwright (for example with `Range.getClientRects()` and `getComputedStyle`). This is cheaper and more exact than the re-colour trick.
- The negative Text weight is about human *preference*. Our goal is a faithful clone, so wrong or missing text is a real defect. Text should stay as a pass/fail gate or per-block finding, not a large weight in a visual score.
- Block-Match + Position carry the most weight for humans. Our current score has no position or size term, so it misses the defects that humans notice most.
- `linear_sum_assignment` is available in SciPy (Python). For Node.js, a Hungarian/munkres package would do the same job (not verified here).

### Gaps
- The exact ΔE-to-similarity mapping and the exact CLIP checkpoint string are in the repo code, which I did not read file by file.
- The paper gives no page-level (sample-level) correlation for each metric, only regression coefficients and model-level win-rate agreement.

## Q2. Later benchmarks and the metrics they added

### Takeaway
After Design2Code, benchmarks moved in four directions: (1) DOM-structure metrics (TreeBLEU, DOM LCS), (2) element-level layout/style metrics (layout IoU per component type, WebRenderBench RDA/GDA/SDA), (3) MLLM-as-judge scores (Gemini/GPT/GLM), and (4) interaction and functional tests (Interaction2Code, WebGen-Bench, ArtifactsBench). CLIP + SSIM stay common as cheap global scores.

### Cited Findings
- **Pix2Code (2017, older):** metric is per-token classification error on a DSL, averaged over the test set; length mismatch counts as error; label text is ignored. Reports over 77% accuracy. — [pix2code arXiv 1705.07962](https://arxiv.org/abs/1705.07962); [pix2code GitHub mirror](https://github.com/2php/pix2code). A 2020 paper argues token-similarity scores do not reflect output quality. — [PixCoder arXiv 2007.02272](https://arxiv.org/pdf/2007.02272)
- **WebSight (2024):** 823k synthetic pages; a 2026 survey lists its metrics as BLEU, TreeBLEU, SSIM. — [Beyond NL2Code survey, arXiv 2606.15932](https://arxiv.org/html/2606.15932)
- **Web2Code (2024):** 884.7k examples (survey) / 1179.7k instruction-response pairs (project). Its Webpage Code Generation Benchmark (WCGB) is an online GPT-4 Vision evaluation based on image similarity; the companion benchmark uses yes/no questions. — [Web2Code arXiv 2406.20098](https://arxiv.org/html/2406.20098v1); [project page](https://mbzuai-llm.github.io/webpage2code); [survey](https://arxiv.org/html/2606.15932)
- **WebCode2M / Vision2UI (2024):** TreeBLEU = |S(t) ∩ S(t_r)| / |S(t_r)|, where S is the set of 1-height subtrees (a tag plus its children's tags, encoded as a string). Only tag names are kept. — [WebCode2M arXiv 2404.06369](https://arxiv.org/html/2404.06369v2). JanusCoder describes the denominator as the candidate tree instead of the reference tree, so the two versions differ. — [JanusCoder arXiv 2510.23538](https://arxiv.org/pdf/2510.23538). The survey lists WebCode2M metrics as TreeBLEU, SSIM, error rate. — [survey](https://arxiv.org/html/2606.15932)
- **Sketch2Code (Oct 2024):** adds IoU-based Layout Similarity. Components of 7 types (video, image, text block, form/table, button, nav bar, divider) are found with CSS selectors. Per type c: IoU(c) = area(A′c ∩ Ac) / area(A′c ∪ Ac) over the union of that type's boxes. Overall = weighted mean, weight_c = (A′c + Ac) / Σ(A′c′ + Ac′). It also reports the Design2Code visual score (mean of the 5 sub-scores). — [Sketch2Code arXiv 2410.16232](https://arxiv.org/html/2410.16232v1)
- **Interaction2Code (Nov 2024; ASE 2025):** full-page CLIP, SSIM, OCR-text BLEU, Widget Similarity and Widget Match Rate (from GUIPilot). Interaction-part metrics: CLIP, SSIM, Text, Position P = 1 − max(|Δx|, |Δy|), Implement Rate (webdriver detects the interaction), and human-judged Usability Rate. The interaction region is found by triggering the element in Selenium and taking the bounding box of the pixel difference |A − B| between before/after screenshots. — [Interaction2Code arXiv 2411.03292v3](https://arxiv.org/html/2411.03292v3); repo [WebPAI/Interaction2Code](https://github.com/WebPAI/Interaction2Code)
- **Image2Struct (NeurIPS 2024):** Earth Mover Similarity (EMS) between image patches, plus pixel/perceptual metrics. It is validated against code edit distance, not against humans. — [Image2Struct arXiv 2410.22456](https://arxiv.org/html/2410.22456v1)
- **DesignBench (2025):** 900 samples across vanilla HTML, React, Vue, Angular; tasks generate, edit, repair. Metrics: CLIP (semantic), SSIM (layout), Compilation Success Rate, Code Modification Location Similarity (Jaccard of AST edit operations), Code Modification Content Similarity (CodeBLEU over matched edits), and a GPT-4o 0–10 judge for edit and repair. — [DesignBench arXiv 2506.06251](https://arxiv.org/html/2506.06251v3); repo [WebPAI/DesignBench](https://github.com/WebPAI/DesignBench)
- **FullFront (May 2025):** CLIP Score, DINOv2 Score ("finer-grained structural and visual fidelity"), Gemini 2.5 Flash Visual Score (0–10 on ten criteria incl. alignment and spacing), Code Score, and Interaction Success Rate. Code Score parses both pages to DOM + CSS: structure = LCS ratio of DOM tag sequences; content = matched text/images/forms compared on content, key styles, critical attributes, scaled by "implementation rate" (share of reference elements reproduced); combined with fixed weights (Appendix F.2). — [FullFront arXiv 2505.17399](https://arxiv.org/html/2505.17399). The 2026 survey lists FullFront metrics only as Gemini visual score + code score, which is less complete than the paper. — [survey](https://arxiv.org/html/2606.15932)
- **WebGen-Bench (May 2025):** functional tests run by a web-navigation UI agent; Accuracy = YES × 1 + PARTIAL × 0.5; plus an LLM-judge appearance score. Best agent stack reached 27.8% functional success; fine-tuned WebGen-LM-32B reached 38.2%. — [WebGen-Bench arXiv 2505.03733](https://arxiv.org/html/2505.03733v1)
- **ArtifactsBench (July 2025, Tencent):** runs each artifact in a sandbox, takes three sequential interaction screenshots, and scores with an MLLM referee (Gemini-2.5-Pro and Qwen2.5-VL-72B) against task-specific 10-dimension checklists. — [ArtifactsBench arXiv 2507.04952](https://arxiv.org/html/2507.04952v2); repo [Tencent-Hunyuan/ArtifactsBenchmark](https://github.com/Tencent-Hunyuan/ArtifactsBenchmark)
- **WebRenderBench (Oct 2025):** 22.5k real portal pages. RDA (relative layout difference of associated elements): per associated element pair, 100 × w × posSim(left) × posSim(top). GDA: element-count difference inside axis-aligned "race groups". SDA: style difference (colour, font size, border radius) per associated element, weighted by group size. Used as RL rewards (ALISA). — [Emergent Mind summary of arXiv 2510.04097](https://www.emergentmind.com/topics/webrenderbench) (secondary source; primary paper at [arXiv 2510.04097](https://arxiv.org/html/2510.04097v1) not read)
- **UI2Code^N (Nov 2025, Zhipu/zai-org):** evaluates on Design2Code, Flame-React-Eval and Web2Code. Uses a VLM verifier: GLM-4.5V absolute 0–100 similarity score for drafting, and a fine-tuned pairwise comparator ("is C closer to target A than B?") for polishing. — [UI2Code^N arXiv 2511.08195](https://arxiv.org/html/2511.08195v4); repo [zai-org/UI2Code_N](https://github.com/zai-org/UI2Code_N)
- **2026 survey table** also lists IW-Bench (element/layout accuracy), WebGen-V Bench (layout/style consistency), MRWeb (functionality completeness), Web-Bench (pass@k), IWR-Bench (interaction fidelity), UIClip (design-quality score), AUI-Gym, WebVIA, DesignArena and Code Arena WebDev (human preference arenas). — [Beyond NL2Code survey, arXiv 2606.15932, v3 30 Aug 2026](https://arxiv.org/html/2606.15932)
- **UIBenchKit (May 2026):** open-source toolkit to unify design-to-code evaluation (environment setup, inference, rendering, a multi-metric comparison view). Project page uibenchkit.com. The abstract does not list metrics or a repo licence. — [UIBenchKit arXiv 2605.13141](https://arxiv.org/abs/2605.13141)
- Survey warnings: browser rendering "biases the field toward appearance-level correctness"; IWR-Bench shows "a visual fidelity score of 64.25% while reaching only 24.39% on interactive function"; "visual critics can still overfit to static appearance". — [survey](https://arxiv.org/html/2606.15932)

### Inferences
- DOM-structure metrics (TreeBLEU, FullFront DOM LCS) are a poor fit for React → Liquid. A Shopify theme adds section wrappers and different markup for the same visual result, so these metrics would punish valid output. FullFront's authors say Code Score keeps "a non-zero penalty for valid render-equivalent implementations". — [FullFront](https://arxiv.org/html/2505.17399)
- Element-level metrics on rendered boxes (Design2Code blocks, Sketch2Code typed IoU, WebRenderBench RDA/SDA) are DOM-agnostic and fit our case best.
- The Interaction2Code pixel-diff method (trigger an element, diff before/after screenshots, box the change) is a cheap way to upgrade our "clicks 20%" to "the click causes the same visible change on both sites".

### Gaps
- Flame-React-Eval: no source found that defines its metric; only that UI2Code^N uses it.
- Web2Code WCGB judge categories and scale: not verified (paper not read in full).
- WebRenderBench element association method, weight values, and code release: not confirmed from the primary paper.
- "Sightseer" (the model trained on WebSight) and "Vision2UI" as separate benchmarks: no separate metric details found beyond the survey table.
- 2026 benchmarks found but not read: WebCoderBench "interpretable evaluation metrics" ([arXiv 2601.02430](https://arxiv.org/html/2601.02430v1)), WebUIBench ([arXiv 2506.07818](https://arxiv.org/html/2506.07818v1)), VISTA ([arXiv 2605.26144](https://arxiv.org/pdf/2605.26144)), Cookie-Bench ([arXiv 2605.30000](https://arxiv.org/pdf/2605.30000)), JoyFrontBench ([arXiv 2611.14952](https://arxiv.org/pdf/2611.14952)), LaTCoder ([arXiv 2508.03560](https://arxiv.org/html/2508.03560v1)). These may hold newer metrics.

## Q3. How well do automatic metrics agree with humans (CLIP vs SSIM vs MLLM judge vs block metrics)?

### Takeaway
No study runs CLIP, SSIM, DINO, block metrics and an MLLM judge head-to-head on one human-rated webpage set. The best evidence is: block/position metrics drive human preference in Design2Code; layout IoU beats inter-human agreement in Sketch2Code; reference-based pairwise VLM comparators reach 85–94% agreement; CLIP is weak on layout. Agreement is much higher at model level than at single-page level.

### Cited Findings
- Design2Code: logistic regression on its five metrics predicts pairwise human wins at 79.9% test accuracy; Position (0.7605) and Block-Match (0.7429) have the largest coefficients, CLIP 0.4929, Color 0.3461, Text −0.3541. — [Design2Code](https://arxiv.org/html/2403.03163)
- Sketch2Code: layout IoU agreed with human pairwise layout judgments 69.2% of the time, vs 65.8% agreement between humans (Fleiss κ = 0.47). Satisfaction rate vs IoU: r² = 0.87, Kendall τ = 0.72 (model level). The paper gives two different p-values (0.00008 vs 0.0008). — [Sketch2Code](https://arxiv.org/html/2410.16232v1)
- FullFront: Spearman ρ with human preference: Code Score 0.9152, Gemini Visual Score 0.9364. No human correlation reported for CLIP or DINOv2. — [FullFront](https://arxiv.org/html/2505.17399)
- UI2Code^N: fine-tuned pairwise comparator agrees with humans 94% (100 held-out samples); GPT-5 85%; zero-shot GLM-4.5V 62%. On Design2Code-HARD, VLM pairwise decisions vs humans: Pearson 0.93, Spearman 1.0 at model level; VLM sample scores vs human ratings: Pearson 0.65 at sample level. — [UI2Code^N](https://arxiv.org/html/2511.08195v4)
- UI2Code^N on CLIP: CLIP "shows limited sensitivity to structural and layout differences"; models with very different block and position accuracy get similar CLIP scores; CLIP as an RL reward degraded results vs SFT. — [UI2Code^N](https://arxiv.org/html/2511.08195v4)
- DesignBench: GPT-4o judge matched human majority labels at 95.54% (359 edit samples) and 91.89% (111 repair samples); inter-annotator κ 0.8648 / 0.8428. No human correlation for CLIP or SSIM. — [DesignBench](https://arxiv.org/html/2506.06251v3)
- ArtifactsBench: MLLM-referee rankings have 94.4% ranking consistency with WebDev Arena and up to 90.95% pairwise agreement with human experts (280-instance expert study). — [ArtifactsBench](https://arxiv.org/html/2507.04952v2). A later paper (ReLook) describes the validation differently (200 tasks, κ > 0.85, Spearman 0.87/0.83); not reconciled. — [ReLook arXiv 2510.11498](https://arxiv.org/pdf/2510.11498)
- WebDevJudge (ICLR 2026): for open-ended web-dev quality (no exact reference), best LLM judges reach about 66–70% agreement with experts vs about 85% human-human; failures are in recognizing functional equivalence and verifying feasibility. Secondary sources quote different exact numbers. — [WebDevJudge arXiv 2510.18560](https://arxiv.org/html/2510.18560v2); repo [lcy2723/WebDevJudge](https://github.com/lcy2723/WebDevJudge)
- Image2Struct metrics (EMS etc.) are validated against code edit distance, not humans. — [Image2Struct](https://arxiv.org/html/2410.22456v1)
- Interaction2Code says its human results are "consistent" with automatic metrics but gives no correlation or kappa. — [Interaction2Code](https://arxiv.org/html/2411.03292v3)
- Outside web pages, MLLM judges for chart-to-code reach Pearson 0.67–0.74 vs humans (GPT-4o 0.7387). — [arXiv 2604.24559](https://arxiv.org/pdf/2604.24559)

### Inferences
- MLLM judges agree with humans much better when they compare against a reference (DesignBench, UI2Code^N pairwise: 85–95%) than when they judge open-ended quality (WebDevJudge: 66–70%). Our task is reference-based, which is the favourable case.
- Page-level agreement is the number that matters for a per-page/per-section QA gate. UI2Code^N shows it can drop to Pearson 0.65 even when model-level agreement is 0.93. So model-level figures (0.975, 0.93, 94.4%) overstate how reliable a metric is on one page.
- CLIP and SSIM have no published webpage human-agreement numbers in the sources read. They should not be the main score.

### Gaps
- No source found that reports SSIM, DINOv2, SigLIP, LPIPS or DreamSim agreement with humans specifically on webpage screenshots.
- No source found on section-crop (rather than full-page) human agreement.

## Q4. Perceptual and semantic image metrics (CLIP, DINOv2, SigLIP, LPIPS, DreamSim): cost, speed, per-section use

### Takeaway
On general images, DreamSim and large-model embeddings (DINO/DINOv2/CLIP) match human similarity judgments best (~94–96% on NIGHTS), better than LPIPS. All work at 224×224 input, so a tall page or section must be tiled or it loses detail. For UI, CLIP is weak on layout; DINOv2 is used for "finer-grained structural" fidelity in FullFront. No source gave CPU timings.

### Cited Findings
- DreamSim (NeurIPS 2023) reaches 96.16% accuracy on the NIGHTS human-similarity dataset and outperforms prior learned metrics and large vision models. — [DreamSim arXiv 2306.09344](https://arxiv.org/html/2306.09344v3)
- DreamSim README NIGHTS val/test: ensemble (CLIP + DINO + OpenCLIP, ViT-B/16) 96.9 / 96.2; open_clip_vitb32 95.6 / 95.3; dino_vitb16 95.6 / 94.8; dinov2_vitb14 94.9 / 95.0; clip_vitb32 94.9 / 93.6; dinov2 patch variant 95.5 / 95.1. These rows are DreamSim-tuned variants, not untuned baselines. Single-branch models give "~3x speedup over the ensemble". Input is 3 × 224 × 224. Install: `pip install dreamsim`. Examples use CUDA; CPU is not discussed. — [DreamSim README](https://raw.githubusercontent.com/ssundaram21/dreamsim/main/README.md)
- The DreamSim paper notes LPIPS works on 64×64 patches and that strong vision features can become decorrelated from perceptual similarity without tuning. — [DreamSim paper](https://arxiv.org/html/2306.09344v3)
- Design2Code resizes full screenshots to squares and uses CLIP ViT-B/32 with text inpainted out. — [Design2Code](https://arxiv.org/html/2403.03163)
- FullFront uses DINOv2 for "finer-grained structural and visual fidelity" and CLIP for "high-level semantic consistency". — [FullFront](https://arxiv.org/html/2505.17399)
- UIClip (UIST 2024): CLIP B/32 fine-tuned in four stages on about 2.3M UI screenshots to score design quality + relevance to a text description; the authors say base CLIP is "not well-suited" to judge UI quality. Checkpoints on Hugging Face (BigLab), model card says MIT. It scores quality, not similarity to a reference. — [UIClip arXiv 2404.12500](https://arxiv.org/html/2404.12500v1); [Hugging Face biglab](https://huggingface.co/collections/biglab/uiclip-uist-2024)
- UI2Code^N: CLIP has limited sensitivity to layout and structure differences. — [UI2Code^N](https://arxiv.org/html/2511.08195v4)

### Inferences
- ViT-B-size encoders (CLIP B/32, DINOv2 B/14, single-branch DreamSim) are small enough to run on a CPU-only Linux server for a few dozen section crops per page. This is an inference from model size; I found no published CPU timing.
- For per-section use, crop each matched band from both screenshots at the same width, then tile tall crops into ~224-px-high squares and average the tile scores. Squashing a full page into 224×224 (as Design2Code does) hides small layout errors.
- DreamSim or DINOv2 is a better choice than CLIP for "does this section look the same", given NIGHTS results and the CLIP layout criticism. These give one number per crop, so they are a triage signal, not a fix instruction.
- SSIM and pixel diff are free and exact-alignment-sensitive. They work well for a clone check when both crops have the same width and the content is aligned, but they over-penalize a small vertical shift. Use them on aligned element crops rather than whole pages.

### Gaps
- No CPU/GPU latency numbers found for CLIP, DINOv2, SigLIP, LPIPS or DreamSim on UI crops.
- SigLIP: no source found that evaluates it for webpage or UI similarity.
- LPIPS: no UI-specific human-agreement study found.

## Q5. Which metrics give localized, actionable feedback (which block, which property)?

### Takeaway
Block- and element-level metrics are the actionable ones: Design2Code per-block matching, Sketch2Code per-type IoU, WebRenderBench per-element position/style, FullFront per-element content/style matching, and Interaction2Code's changed-region box. Global scores (CLIP, SSIM, DINO, DreamSim, a single MLLM score) only say "this page/section differs". Reference-based MLLM pairwise judges and checklists (ArtifactsBench, UI2Code^N) can give natural-language reasons but at higher cost.

### Cited Findings
- Design2Code produces matched block pairs, so each pair has its own text Dice, position delta, and CIEDE2000 colour delta; unmatched blocks are listed as missed or hallucinated. — [Design2Code](https://arxiv.org/html/2403.03163)
- WebRenderBench RDA and SDA are defined per associated element pair (position and style: colour, font size, border radius); GDA works per aligned group. These were used as RL rewards. — [Emergent Mind summary of WebRenderBench](https://www.emergentmind.com/topics/webrenderbench)
- Sketch2Code IoU is computed per component type (image, text block, button, nav bar, etc.), so it says which type of element is misplaced. — [Sketch2Code](https://arxiv.org/html/2410.16232v1)
- FullFront Code Score matches elements and compares content, key styles and critical attributes (image sources, form types), and reports an implementation rate (share of reference elements reproduced). — [FullFront](https://arxiv.org/html/2505.17399)
- Interaction2Code locates the region an interaction changes via before/after pixel diff and checks Implement Rate through the webdriver. — [Interaction2Code](https://arxiv.org/html/2411.03292v3)
- ArtifactsBench scores against 10-dimension, task-specific checklists over three interaction screenshots. — [ArtifactsBench](https://arxiv.org/html/2507.04952v2)
- UI2Code^N uses a pairwise VLM comparator to decide if a refinement moved closer to the target, as a reward for iterative polishing. — [UI2Code^N](https://arxiv.org/html/2511.08195v4)

### Inferences
- A score design that follows the evidence and also drives a fixer:
  1. Pair sections (our bands) as now, then match text blocks inside each pair with an assignment on text similarity (threshold ~0.5 as in Design2Code).
  2. For each matched block, emit findings: text differs (Dice), moved (Δx, Δy in px and normalized), resized (Δw, Δh), colour ΔE2000, font size/weight/family differences from computed style.
  3. Emit unmatched reference blocks as "missing" and unmatched clone blocks as "extra", weighted by area (Block-Match).
  4. Add non-text elements (images, buttons, nav, dividers) with Sketch2Code-style per-type IoU inside the section.
  5. Add a per-section DreamSim/DINOv2 score on tiled crops as a catch-all for backgrounds, images and decoration that block metrics miss.
  6. Use a reference-based pairwise VLM check only on sections that fail the cheap metrics, to get a natural-language reason and to confirm.
- Section score weights could start from the Design2Code regression (Position ≈ Block-Match > CLIP-like visual > Color), with text kept as a separate hard gate. These weights would need calibration on our own human-labelled pairs.
- Each finding carries a block id, selector and screenshot box, which an AI fixer can act on directly ("button in hero is 24px lower and #1a1a1a vs #000").

### Gaps
- No source reports how much fixer success improves with localized findings vs a single score for design-to-code; UI2Code^N uses only a pairwise "better/worse" reward.

## Q6. Open-source code we could reuse on a Linux server (Node.js/Playwright or Python)

### Takeaway
Most metric code is Python and small. Design2Code (Playwright + SciPy + CLIP) is the closest match to our need. DreamSim is a pip package. Licences vary and some repos say "research only", so re-implementing short formulas is the low-risk path.

### Cited Findings
- Design2Code: Python 3.11, Playwright, `metrics/multi_processing_eval.py`; MIT code licence file but README says research use only. — [NoviScl/Design2Code](https://github.com/NoviScl/Design2Code)
- DesignBench: repo WebPAI/DesignBench; judge prompts in repo; licence not stated in paper. — [DesignBench](https://arxiv.org/html/2506.06251v3)
- Interaction2Code: repo WebPAI/Interaction2Code (Selenium-based interaction capture). — [Interaction2Code](https://arxiv.org/abs/2411.03292)
- ArtifactsBench: repo Tencent-Hunyuan/ArtifactsBenchmark. — [ArtifactsBench](https://github.com/Tencent-Hunyuan/ArtifactsBenchmark)
- UI2Code^N: code and models at zai-org/UI2Code_N; model under a research-only, non-commercial licence. — [UI2Code^N](https://arxiv.org/html/2511.08195v4)
- WebDevJudge: code and data at lcy2723/WebDevJudge. — [WebDevJudge](https://arxiv.org/html/2510.18560v2)
- DreamSim: `pip install dreamsim`; Linux + Python 3. — [DreamSim README](https://raw.githubusercontent.com/ssundaram21/dreamsim/main/README.md)
- UIClip checkpoints: Hugging Face BigLab, MIT on model card. — [UIClip](https://huggingface.co/biglab/uiclip_jitteredwebsites-2-224-paraphrased)
- UIBenchKit (2026): open-source toolkit, project page uibenchkit.com; repo and licence not stated in the abstract. — [UIBenchKit](https://arxiv.org/abs/2605.13141)
- Awesome-Visual-Coding: a source-audited catalog of design-to-code and evaluation work (not read). — [kissshhot/Awesome-Visual-Coding](https://github.com/kissshhot/Awesome-Visual-Coding)

### Inferences
- Our pipeline already uses Playwright, so the DOM-based parts (block boxes, computed styles, assignment matching, IoU, ΔE2000) can live in Node.js. The embedding metrics (DreamSim/DINOv2) are easiest as a small Python service on the same server.
- UI2Code^N's research-only, non-commercial model licence rules it out for a paid product without a separate licence.

### Gaps
- Licences for DesignBench, Interaction2Code, ArtifactsBench and WebDevJudge code were not checked repo by repo.
- DreamSim code licence not stated in the README read (the paper page shows CC BY-NC-SA 4.0 for the paper text, not necessarily the code). — [DreamSim arXiv HTML header](https://arxiv.org/html/2306.09344v3)

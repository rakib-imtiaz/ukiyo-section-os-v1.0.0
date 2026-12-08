# Chat-to-edit UX in AI website and theme builders (state as of December 2026)

*All sources were read on 2026-12-05. Research was read-only. Quotes come from a page-reading tool, so check the exact wording on the live page before you publish a quote. Items marked "older" are before 2026. Items marked "search snippet" were not opened in full.*

## 1. Shopify: what does Sidekick do in the admin and in the theme editor, and how does it confirm before it acts?

### Takeaway
Shopify now has two chat-to-edit surfaces. The classic theme editor has Sidekick for settings, sections and generated blocks, and the new **Canvas** (launched 2026-10-01, early access) lets Sidekick edit the theme files directly. Sidekick promises that it cannot change the *live* store without approval, but inside the theme editor and Canvas it applies changes to the draft at once, with no documented plan or confirm step. The safety net is "publish later" plus version history.

### Cited Findings

**Sidekick in the admin (general)**
- On desktop, "From most pages, Sidekick opens in a panel beside the page, so you can chat and keep working on the page at the same time." On Shopify Home it fills the window. The user can expand it to full window and collapse it again. — [Shopify Help: Getting started with Sidekick](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/set-up)
- Shopify states that Sidekick "can't change your live store without your approval." Generated content is applied only when the user clicks **Apply**. For store changes, the user clicks **Start review** on a **Store changes** card to review and publish the drafted changes. — [Shopify Help: Getting started with Sidekick](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/set-up)
- Sidekick "presents changes for your review before applying them." For long tasks it works in the background, also after the user closes the chat, and "notifies you when they're ready for review." — [Shopify Help: Sidekick](https://help.shopify.com/en/manual/shopify-admin/productivity-tools/sidekick)
- "Sidekick plans the steps and then works through them." It also has saved skills, memory, voice mode and screen sharing. — [Shopify Help: Sidekick](https://help.shopify.com/en/manual/shopify-admin/productivity-tools/sidekick)
- Text fields that Sidekick fills are highlighted in purple "so you can review the changes before you accept them." For discounts, segments and other store items: "You review each result before it takes effect in your store." A generated image is not added to the store until the user clicks **Save to files**. — [Shopify Help: Generating content with Sidekick](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/generate-content)
- File input: up to 10 files per message, each 15 MB or smaller. Types are JPEG, PNG and WebP images, plus PDF, CSV, plain text and JSON. The user can also attach files from the Shopify admin. — [Shopify Help: Getting started with Sidekick](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/set-up)
- For image generation, Sidekick can use "up to 5 reference images for each image that it generates" (JPEG, PNG, WebP, 15 MB or smaller). — [Shopify Help: Generating content with Sidekick](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/generate-content)
- Limit: Sidekick "can't edit images within a store theme or your product list." — [Shopify Help: Getting started with Sidekick](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/set-up)
- Chat history: the user clicks the conversation title in the Sidekick panel to go back to an earlier chat. Queued messages (send while Sidekick responds) work on desktop only. — [Shopify Help: Getting started with Sidekick](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/set-up)

**Sidekick in the classic theme editor**
- 2025-12-10 changelog (older, Winter '26 Edition): the user describes theme changes and Sidekick "applies them immediately." The user can also click a section or block in the theme preview and ask Sidekick to change only that element. It works with all themes that the Online Store theme editor can edit. The entry does not say how to review or undo. — [Shopify changelog: Customize your theme with Sidekick](https://changelog.shopify.com/posts/customize-your-theme-with-sidekick)
- In the theme editor, Sidekick can change theme settings, add existing sections and blocks, and generate new theme blocks from a text prompt. Example prompt: "Make my store feel more retro". — [Shopify Help: Generating content with Sidekick](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/generate-content)
- "Sidekick writes the result directly into your theme," and the page says "Review all generated text and code before you publish it." — [Shopify Help: Using Sidekick in the theme editor](https://help.shopify.com/en/manual/online-store/themes/customizing-themes/theme-editor/sidekick)
- General theme editor rule: undo and redo reverse only unsaved customizations. After a save, the user can no longer undo. (search snippet) — [Shopify Help: Theme editor features overview](https://help.shopify.com/en/manual/online-store/themes/customizing-themes/theme-editor/features-overview)

**Generated ("AI") theme blocks**
- Flow: click a section, click **Add block**, click **Generate**, type a description, click **Generate**. Sidekick writes the code. The user previews the block in the editor, then clicks **Keep**, or discards the block, or gives follow-up instructions. — [Shopify Help: Generating theme blocks](https://help.shopify.com/en/manual/online-store/themes/customizing-themes/theme-editor/sidekick/generate-blocks)
- After **Keep**, "the new block is added to the block picker." The Liquid file goes into the theme's **blocks** folder, and "The generated Liquid file is self-contained." — [Shopify Help: Generating theme blocks](https://help.shopify.com/en/manual/online-store/themes/customizing-themes/theme-editor/sidekick/generate-blocks)
- Availability: all Theme Store themes (not vintage themes). Plans: Free trial, Basic, Grow, Advanced and Plus, but not Starter. The user needs owner, administrator, or a role with the Edit Code permission. A third-party theme must be purchased first. — [Shopify Help: Generating theme blocks](https://help.shopify.com/en/manual/online-store/themes/customizing-themes/theme-editor/sidekick/generate-blocks)
- Warnings: "AI-generated code may not always be perfect." The merchant must review and test the block. Shopify Support and theme developers do not support the generated code. "After you delete a file, it can't be recovered." — [Shopify Help: Generating theme blocks](https://help.shopify.com/en/manual/online-store/themes/customizing-themes/theme-editor/sidekick/generate-blocks)
- The page does not describe image attachments as a reference for block generation. Prompts are text only on that page. — [Shopify Help: Generating theme blocks](https://help.shopify.com/en/manual/online-store/themes/customizing-themes/theme-editor/sidekick/generate-blocks)
- Developer side: a section must accept theme blocks (`@theme` in its `blocks` schema). Shopify wraps generated blocks in a platform section named `_blocks.liquid`, which a theme can override. — [shopify.dev: AI-generated theme blocks](https://shopify.dev/docs/storefronts/themes/architecture/blocks/ai-generated-theme-blocks)
- History (older, 2025-05-23): the Summer '25 Edition introduced Horizon with 10 free themes, an AI block editor, and an AI theme builder ("generate up to 3 personalized themes for free"). — [TechRadar](https://www.techradar.com/pro/shopify-just-dropped-150-updates-including-a-new-ai-store-theme-builder)

**Mobile editor**
- 2026-06-17: Shopify rebuilt the mobile Online Store Editor. Sidekick is "now in the editor." When the user selects a section or block, a contextual Sidekick input appears that already knows the selection. — [Shopify changelog: Online Store Editor with Sidekick on mobile](https://changelog.shopify.com/posts/online-store-editor-with-sidekick-on-mobile)
- The edition post dated 2026-06-17 is titled "Spring '26 Edition" and says merchants can ask Sidekick to change the online store from the phone. It does not mention approvals for theme edits. — [Shopify News: Spring '26 Edition](https://www.shopify.com/news/spring-26-edition-merchant)

**Canvas (2026-10-01, early access)**
- "Canvas turns the whole online store into a workspace for creativity and collaboration with Sidekick." "Sidekick now works directly on the theme's files, guided by instructions and skills for building stores." — [Shopify News: Introducing Canvas](https://www.shopify.com/news/introducing-canvas)
- "Merchants review changes as they land, while Sidekick takes screenshots to inspect its work." The preview is "a render of the real code behind the store." "Canvas is not replacing the existing editor yet." — [Shopify News: Introducing Canvas](https://www.shopify.com/news/introducing-canvas)
- Layout: a top bar, a canvas with all templates side by side, and a **Work with Sidekick** field at the bottom of the screen. With no block selected the request applies to the whole theme. With a block selected, a second field appears for that block. After the user submits, a Sidekick chat opens. The user can keep several chats and switch with the conversation title or **Recents**. — [Shopify Help: Using and navigating Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/navigating)
- Preview: width presets (Wide, Desktop, Tablet, Mobile) or a custom pixel width. A **Select** tool toggles between "edit blocks and text" and "browse the store as a customer". — [Shopify Help: Using and navigating Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/navigating)
- "To request a change to a specific block, click the block in the template preview." — [Shopify Help: Creating and customizing themes in Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/customizing)
- For themes created in Canvas, Sidekick reads two files before it changes anything: "`AGENTS.md` describes how the theme is built, and `DESIGN.md` records your store's design direction." — [Shopify Help: Creating and customizing themes in Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/customizing)
- Save model: "Your changes are saved automatically in Canvas, so there's no save button." For a published theme, customers see the old version until the user clicks **Update** and then **Publish changes**. — [Shopify Help: Creating and customizing themes in Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/customizing)
- Undo: keyboard undo works for manual changes only. "When Sidekick makes a change, your undo history is cleared." To reverse a Sidekick change, the user asks Sidekick to reverse it or restores an earlier version from **Version history** (select a version, review its preview, click **Restore**). — [Shopify Help: Creating and customizing themes in Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/customizing)
- If the theme fails validation at publish, the dialog lists the errors and offers **Fix with Sidekick**. — [Shopify Help: Creating and customizing themes in Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/customizing)
- The help pages do not describe a plan step, a clarifying-question step or an approval step before Sidekick changes a theme in Canvas. — [Shopify Help: Creating and customizing themes in Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/customizing)
- Requirements and limits: desktop only, early access, staff need the **Edit code** theme permission. Shopify themes and custom themes work. Third-party themes do not. A theme edited in Canvas opens only in Canvas, gets no theme updates, and its files cannot be downloaded. No app blocks or app embeds, no markets, no translation in Canvas. The user cannot add a block by hand, only through Sidekick. — [Shopify Help: Canvas requirements](https://help.shopify.com/en/manual/online-store/themes/canvas/requirements)
- Shopify told developers there is "not yet full backwards compatibility with 3P themes" and that this is not intentional. — [Shopify developer community announcement](https://community.shopify.dev/t/introducing-canvas-a-new-way-for-merchants-to-design-their-online-store-with-sidekick/38211)
- TechCrunch (2026-10-01): Canvas is "desktop-only". The first release has no third-party theme support, app blocks, markets, translations, rollouts or theme updates. Merchants "can still click on individual elements to make changes directly." — [TechCrunch](https://techcrunch.com/2026/10/01/shopify-debuts-canvas-a-way-to-build-online-stores-by-chatting-with-ai/)

### Inferences
- Shopify's confirm model is "apply to the draft now, approve at publish". It is not "approve before each change". The only per-item accept step in the theme area is **Keep / discard** for a generated block. The Manasites owner's rule (say exactly what will change, then ask) is stricter than Shopify's own tool. That is a clear point of difference.
- Canvas shows the risk of the "apply now" model: Sidekick changes clear the undo history, so the user must use chat ("reverse that") or a full version restore. Manasites should give each AI change its own restore point.
- Canvas uses the same context-file idea as coding agents (`AGENTS.md`, `DESIGN.md`). A Manasites build could keep a similar design-notes file so that the chat keeps design choices between sessions.
- Canvas locks the theme in: it opens only in Canvas, has no file download and no app blocks, and does not accept third-party themes. A theme from Manasites is a custom theme, so Canvas may accept it, but a merchant who then edits it in Canvas cannot go back to the classic editor. Manasites can sell "edit by chat, and keep a normal, portable theme".
- Shopify's element-first input is worth a copy: select a block, and a second, scoped prompt field appears. It tells the user what the request will touch before they type.

### Gaps
- I found no Winter '27 Edition page as of 2026-12-05. Shopify may release it later in December. Check again before the report ships.
- Edition naming is not consistent. Shopify's own post dated 2026-06-17 says "Spring '26 Edition", but third-party blogs call the mid-2026 release "Summer '26". The page `shopify.com/editions/summer2026` returned 404.
- No source says if Sidekick uses an attached screenshot as a *design reference* for a theme edit ("make a side menu like this picture"). The docs only confirm file upload to chat and reference images for image generation.
- No source describes a diff view of theme file changes in Canvas, or the cost or limit of Sidekick theme edits.
- The exact undo behavior for a Sidekick edit in the *classic* theme editor is not documented in the pages I read.

## 2. Lovable, Bolt.new, v0, Replit Agent, Emergent, Base44, Framer, Webflow, Wix and Cursor / Claude Code: how does each one handle the eight parts of chat-to-edit?

### Takeaway
The market has settled on one layout: chat on one side, a live preview on the other, and a "select an element in the preview" tool that scopes the next prompt. Most tools also split "talk or plan" from "build", save a restore point for each AI turn, and show the credit cost only after the run. Only Base44 has a documented approve-each-step switch, and no tool gives a firm price before a build.

### Cited Findings

**Lovable (docs read 2026-12-05)**
- Layout: the project chat is "the panel on the left side of the editor," with the prompt box at the bottom. A preview toolbar sits at the bottom center of the preview. — [Lovable docs: Project chat](https://docs.lovable.dev/features/projects/chat); [Lovable docs: Design / preview toolbar](https://docs.lovable.dev/features/design)
- Attachments: attach, drag or paste. Images, PDF, Word, Excel, PowerPoint, audio and `.fig` files. Up to 10 files per message. 20 MB per file on Free, 256 MB on paid plans. Images total up to 15 MB per message. **Take a screenshot** adds a screen capture. The user can **Draw** on an image to mark a part. — [Lovable docs: Project chat](https://docs.lovable.dev/features/projects/chat)
- Point at an element: **Select elements** in the toolbar, then click. Multi-select with Cmd/Ctrl-click or a drag box. The prompt applies to all selected elements. **Edit text inline** changes text with no prompt. **Draw annotation** marks an area. Comments on elements are free until the user sends the thread to Lovable. — [Lovable docs: Design / preview toolbar](https://docs.lovable.dev/features/design)
- The toolbar replaced the older Visual edits panel: "Instead of using a separate editing panel, choose a toolbar mode, point at what you want to change, and describe the update in plain language." — [Lovable docs: Design / preview toolbar](https://docs.lovable.dev/features/design)
- Free edits: "100 free inline text edits" per account, each available again after 24 hours. Requests sent with Select elements or Draw annotation are "treated as standard build usage and consumes credits." — [Lovable docs: Design / preview toolbar](https://docs.lovable.dev/features/design)
- Three modes. Chat: "discuss your app and possible changes, without a plan or code changes." Plan: "investigate and write a plan you edit and approve before building." Build (before: Agent mode) is the default and is the "autonomous execution mode." The conversation carries across all three. — [Lovable docs: Modes](https://docs.lovable.dev/features/modes)
- "Plan mode never modifies your code." The plan opens in a **Plan view** as a structured document. The user can edit it, comment on a section, or ask for changes in chat. The plan card has **Approve** and **Skip**. With unsaved edits the button reads **Save & approve**. After approval, Lovable switches to Build mode and starts at once. — [Lovable docs: Plan mode](https://docs.lovable.dev/features/plan-mode)
- The working plan is stored in `.lovable/plan.md`. After approval it moves to a dated file in `.lovable/plan/`. — [Lovable docs: Plan mode](https://docs.lovable.dev/features/plan-mode)
- "Chat mode never changes your project's code or data." When the user asks for a build in Chat mode, a **Start building** card ("Uses credits") appears with **Build** and **Stay in Chat mode**. — [Lovable docs: Chat mode](https://docs.lovable.dev/features/chat-mode)
- Undo: **Undo latest edit** on the newest response (with a confirm). **Revert to this version** on older responses. **Edit message** then **Revert and resend** to take a new direction. Undone changes stay in the chat so the user can apply them again. — [Lovable docs: Project chat](https://docs.lovable.dev/features/projects/chat)
- History: each change makes a version, with "no save button". The user can open a snapshot, see a code diff, jump to the chat message, bookmark a good version, and revert. Revert restores "code only". It "does not restore or roll back your database data." — [Lovable docs: History](https://docs.lovable.dev/features/projects/history)
- Reverting does not refund credits: "Credits pay for the work Lovable performs, so messages you later revert still count." — [Lovable docs: History](https://docs.lovable.dev/features/projects/history)
- Cost display: "Lovable does not show an upfront credit estimate before a Build mode request runs." The **More options** menu under a response shows **Credits used**, which updates during the run. — [Lovable docs: Modes](https://docs.lovable.dev/features/modes)
- Prices: Build mode is usage-based and many requests cost less than one credit. A Plan mode message costs "one credit, plus the cost of any subagent research." Chat messages cost a fraction of a credit, and a daily chat allowance covers them first (the picker shows a **Free** badge). — [Lovable docs: Modes](https://docs.lovable.dev/features/modes); [Lovable docs: Chat mode](https://docs.lovable.dev/features/chat-mode)
- While Lovable works, the user can send follow-ups. Lovable picks them up "at its next natural stopping point, usually within seconds." The stop button keeps completed work and the user pays for work done. — [Lovable docs: Project chat](https://docs.lovable.dev/features/projects/chat)

**Bolt.new (support.bolt.new, read 2026-12-05)**
- Plan mode: click **Plan** in the chatbox. It plans and discusses "without making changes to your code." The quick action **Implement this plan** "auto-switches to Build Mode to apply changes." Other quick actions: **Show an example**, **Refine this idea**. — [Bolt support: Plan mode](https://support.bolt.new/best-practices/plan-mode)
- Plan mode is the current name. The legacy v1 agent calls it Discussion Mode. (search snippet) — [Bolt support: Discussion mode](https://support.bolt.new/docs/discussion-mode)
- Select tool: click **Select**, then click an element in the preview. "The element is added to the chatbox to focus your prompt on only that element." — [Bolt support: Interacting with AI](https://support.bolt.new/building/using-bolt/interacting-ai)
- Visual edits: double-click text or use a small toolbar (font size, alignment, color). Edits show in the preview at once but collect as a pending batch above the chatbox. "Making a visual edit doesn't automatically update your project's code." **Save changes** sends the batch to Bolt. The user can delete one pending edit or the whole batch. — [Bolt support: Visual edits](https://support.bolt.new/building/visual-edits)
- "Making visual edits in the preview is free. Bolt uses tokens only when you save your changes." A typed prompt on a selected element "goes straight to Bolt instead of into a batch." — [Bolt support: Visual edits](https://support.bolt.new/building/visual-edits)
- Version history: "Bolt automatically saves a version of your project after every prompt that processes." The user opens a version to load a preview, clicks **Restore this version**, then **Restore version** to confirm. Versions can be renamed and bookmarked. — [Bolt support: FAQ](https://support.bolt.new/concepts/faq); [Bolt support: Rollback and backup](https://support.bolt.new/managing-projects/rollback-backup)
- "Restoring to an earlier project version will not change your current Bolt or Supabase databases." The user cannot restore while Bolt processes a prompt. — [Bolt support: Rollback and backup](https://support.bolt.new/managing-projects/rollback-backup); [Bolt support: Interacting with AI](https://support.bolt.new/building/using-bolt/interacting-ai)
- Queue: Bolt queues up to 20 prompts and the user can pause, reorder or edit them. Follow-up prompt buttons appear "only when Bolt has a clear next step." — [Bolt support: Interacting with AI](https://support.bolt.new/building/using-bolt/interacting-ai)
- Usage display: "Your usage shows as separate daily and monthly percentage bars." — [Bolt support: FAQ](https://support.bolt.new/concepts/faq)

**v0 by Vercel (v0.app/docs, read 2026-12-05)**
- Design mode opens "beside your running app with layers, selection controls, and an editing panel." Hover highlights elements. Click selects one. — [v0 docs: Design mode](https://v0.app/docs/design-mode)
- The panel has manual style controls and a text box for natural-language requests. v0 attaches a screenshot of the selected element to the request automatically. — [v0 docs: Design mode](https://v0.app/docs/design-mode)
- Edits stay pending with Undo, Redo and Reset, and a before/after toggle. **Apply** sends edits, instructions and screenshots to the chat. "Because Apply produces a new chat version, you can review the diff, keep iterating, or revert just like any other v0 edit." — [v0 docs: Design mode](https://v0.app/docs/design-mode)
- Design mode works only on the latest version of a chat, and not on mobile viewports. — [v0 docs: Design mode](https://v0.app/docs/design-mode)
- v0 has three permission modes (Ask, Auto, Full) for terminal commands and MCP tool calls. The user can stop the agent at any time. v0 can open external URLs "to capture visual references," and it sends the user screenshots of what it sees while it tests. — [v0 docs: Agentic features](https://v0.app/docs/agentic-features)
- Each message has a Diff tab in the code viewer. Design-system import accepts Figma frames and screenshots. — [v0 docs index](https://v0.app/docs/llms.txt)
- Credits are token-based: "When credits are used up, generation pauses." A usage dashboard shows credit use "grouped by project or chat." The Free plan has a daily limit of 7 messages. — [v0 docs: Pricing](https://v0.app/docs/pricing)
- Plan mode: community posts say the v0 docs list "Plan Mode" as a built-in custom instruction, and one user could not find it. (search snippet, 2026) — [Vercel Community](https://community.vercel.com/t/plan-mode-is-not-available-in-instructions/37736)
- Complaint (2026-06-17): the new design mode sends even a heading change to the model. "a simple change to an `<h1>` has sometimes cost me close to **$1.50**" on v0 Max. No staff reply in the thread. — [Vercel Community](https://community.vercel.com/t/new-design-mode-why-do-simple-edits-now-require-ai-credits/44083)

**Replit Agent (docs.replit.com, read 2026-12-05)**
- Planning: "The **Plan** toggle is no longer used." Replit's models "can now recognize when a request benefits from planning and often propose a plan proactively." `/plan` is an optional shortcut. To stop changes the user must say so, for example "Do not implement the changes yet." — [Replit docs: Plan mode](https://docs.replit.com/features/agent/plan-mode); [Replit docs: Plan vs build](https://docs.replit.com/learn/plan-vs-build-mode)
- Conflict: another Replit docs page (search snippet) still describes a Plan toggle that lets the user plan "without modifying any code." The docs are not consistent, and the "no longer used" page looks newer. — [Replit docs: Plan vs build](https://docs.replit.com/learn/plan-vs-build-mode)
- Visual Editor: "Click any element in the Preview to start editing." The panel opens on the right. **Save edits** applies and **Discard** drops the edits. "Simple changes apply directly without consuming AI credits." Complex edits go to Agent and use credits. The user can swap an image or upload one. Web browser only. — [Replit docs: Visual Editor](https://docs.replit.com/learn/design/visual-editor)
- Checkpoints capture project files, "Database contents", and "AI conversation context". Agent makes them at milestones. **Rollback to here** shows a warning and asks for a confirm. — [Replit docs: Checkpoints and rollbacks](https://docs.replit.com/core-concepts/agent/checkpoints-and-rollbacks)
- A rollback leaves the development database unchanged unless the user selects "Database" under "Additional rollback options". The user can roll forward to a later checkpoint until new changes start a new branch. — [Replit docs: Checkpoints and rollbacks](https://docs.replit.com/core-concepts/agent/checkpoints-and-rollbacks)
- Cost: effort-based pricing, with "One checkpoint per request". The Agent tab shows the cost of each checkpoint when the user hovers the usage icon. "Before a paid action starts, Replit asks for confirmation." Usage alerts and hard budget limits exist. — [Replit docs: AI billing](https://docs.replit.com/billing/ai-billing)
- Planning is billed "like any other request, even when no code changes." — [Replit docs: AI billing](https://docs.replit.com/billing/ai-billing)

**Emergent (emergent.sh/docs, read 2026-12-05)**
- A Build/Plan switcher (pill toggle, or ⌥P) sets the mode. Build is the default and starts work when the user sends a prompt. In Plan mode the agent posts a plan proposal card with **Request changes** and **Looks good, let's build it**. The agent builds only after approval. — [Emergent docs: Talk it through first](https://emergent.sh/docs/talk-it-through)
- Planning is billed per token but is cheaper: discussion "is not free, it is the cheap part." — [Emergent docs: Talk it through first](https://emergent.sh/docs/talk-it-through)
- References: for layout problems the docs tell the user to drag a screenshot into chat with a short note such as "this spacing looks too tight." — [Emergent docs: Make it yours](https://emergent.sh/docs/make-it-yours)
- Point at an element: **Canvas edit** in the preview pane. The user selects a design element, a chat window opens for that element, and the agent makes the change. — [Emergent docs: Make it yours](https://emergent.sh/docs/make-it-yours)
- "Emergent saves a checkpoint every time the agent finishes a turn." Each chat message has a **Rollback** button. "You can erase messages and code (the full revert) or messages only." — [Emergent docs: Checkpoints](https://emergent.sh/docs/checkpoints-undo-anything)
- "There is no roll-forward: once you roll back and continue, the erased work is gone." "Rollback affects preview only, your live app keeps running its last published version until you Re-publish." — [Emergent docs: Checkpoints](https://emergent.sh/docs/checkpoints-undo-anything)
- **Fork this chat** copies code, files and database into a new chat. The chat history is summarized, and the user can edit the summary first. — [Emergent docs: Checkpoints](https://emergent.sh/docs/checkpoints-undo-anything)
- Cost control: the user sets a per-session budget on the task form. "If the agent exhausts that budget during a run, it pauses automatically." There is an email alert at 20% of the monthly allowance. The docs describe no pre-run estimate. — [Emergent docs: How credits work](https://emergent.sh/docs/how-credits-work-basics)
- Rollback itself is free, but the user pays again to rebuild lost features. (search snippet. The page returned 404 on direct read.) — [Emergent help: Rollback feature](https://help.emergent.sh/rollback-feature)

**Base44 (docs.base44.com, read 2026-12-05)**
- Layout: "The app editor has 2 main areas: the AI chat on the left, and your app on the right." The preview has a page field, a refresh icon and a device switch (desktop, tablet, mobile). — [Base44 docs: App editor overview](https://docs.base44.com/Getting-Started/app-editor-overview)
- Modes: Build "Acts instantly on your prompts." Discuss "Lets you ask questions or plan your next change, with no code changes until you approve them." A Discuss message uses about 0.3 message credits. — [Base44 docs: AI chat modes](https://docs.base44.com/Building-your-app/AI-chat-modes)
- In Discuss mode a proposed plan appears just above the chat box. The user approves it to build or rejects it to keep talking: "nothing is built until you approve it." — [Base44 docs: AI chat modes](https://docs.base44.com/Building-your-app/AI-chat-modes)
- **Auto approve** toggle: when on, most steps run without a prompt. Steps that still ask include data access changes and npm package installs. When off, the user reviews steps before they run. — [Base44 docs: AI chat modes](https://docs.base44.com/Building-your-app/AI-chat-modes)
- Questions and approval requests appear above the chat box with a counter such as "1/3". The user can **Reject** an approval or **Skip question**. — [Base44 docs: AI chat modes](https://docs.base44.com/Building-your-app/AI-chat-modes)
- Select mode: click an element, then **Design** (manual, no credits), **Edit Element** (AI, uses credits; the button reads "Discuss" in Discuss mode), **Regenerate**, or **Comment**. — [Base44 docs: AI chat modes](https://docs.base44.com/Building-your-app/AI-chat-modes)
- Undo: a **Revert** icon under each message. "Your app goes back to how it was before that message, and later changes are undone too." The docs warn that asking the AI to undo makes a new change and does not restore the old state. — [Base44 docs: App editor overview](https://docs.base44.com/Getting-Started/app-editor-overview); [Base44 docs: AI chat modes](https://docs.base44.com/Building-your-app/AI-chat-modes)
- Version history: "Every change is saved as a version." The user can preview a version, restore it to the editor, or publish it. A restore replaces the draft, "but your newer versions stay in **Version history**." — [Base44 docs: App editor overview](https://docs.base44.com/Getting-Started/app-editor-overview)
- Cost display: click **More actions** under a prompt and read **Credits Used**. A model comparison uses "2× credits". — [Base44 docs: AI chat modes](https://docs.base44.com/Building-your-app/AI-chat-modes)

**Framer (read 2026-12-05)**
- Context: "Select layers on the canvas and add them as context to your chat." `@` references pages, CMS collections, styles or assets. "Upload images, files, or URLs to guide AI toward the exact result you want." — [Framer: Agents](https://framer.com/agent)
- Safety: "Iterate safely by moving AI agent edits to a branch." The page describes no approval step or diff. It advises one chat per task: "Start a new one for each task to keep the agent focused." — [Framer: Agents](https://framer.com/agent)
- Cost guide for the base model: a landing page is about 300 credits, a responsive pass about 150, a large edit about 100, a small edit about 50. The model changes the cost (for example 0.9x or 1.8x). — [Framer blog: AI credits, simpler plans, and lower prices](https://www.framer.com/blog/ai-credits-simpler-plans-and-lower-prices/) (published 2026-06-16)
- Refund for a bad result: "If a result misses for any reason, click “Mark as Bad” in the Changes summary in the chat." Framer returns the credits. — [Framer blog: AI credits, simpler plans, and lower prices](https://www.framer.com/blog/ai-credits-simpler-plans-and-lower-prices/)
- At 80% of the allowance, admins see a warning. At 100%, AI features pause, but "Any prompt that's already running when you reach the limit finishes normally." — [Framer help: How AI credits and Agent pricing work](https://www.framer.com/help/articles/how-ai-credits-and-agents-pricing-work/) (updated 2026-09-30)

**Webflow (help center blocked direct reads; search snippets only)**
- The AI Assistant generates new page sections that match the site's styles. To change a placed design, the user clicks **Continue editing**, sends a request and clicks **Update**. A chat **Undo** button goes back one step. Cmd/Ctrl+Z removes a generated section. (search snippet) — [Webflow help: Modify page designs with the AI Assistant](https://help.webflow.com/hc/articles/34205154436243)
- Webflow calls the output a first draft that the user must review. Section generation was free in beta with usage limits. (search snippet) — [Webflow help: Webflow AI overview](https://help.webflow.com/hc/articles/34297897805715)
- AI code components use Webflow AI credits when the AI creates or changes them. Visual edits to them do not. (search snippet) — [Webflow help: Build AI code components](https://help.webflow.com/hc/en-us/articles/51168990228499)

**Wix (read 2026-12-05)**
- Aria in the Wix Harmony editor (page updated 2026-08-13): **Ask Aria** at the bottom right opens the chat. A selected element is tagged in the chat automatically, so the user does not need to explain which element. The **+** icon uploads images or files. — [Wix support: Working with Aria](https://support.wix.com/en/article/wix-harmony-editor-working-with-aria)
- When the user clicks an Aria action on an element, Aria "immediately works on the change". The page describes no confirm step and no undo. It says "Always review Aria's suggestions or changes before finalizing your site." Aria works on the desktop view only. — [Wix support: Working with Aria](https://support.wix.com/en/article/wix-harmony-editor-working-with-aria)
- Wix AI chat (for some Wix-hosted sites that an AI tool built): "The preview updates as the AI works, so you can check the change before you publish it." The user can attach up to ten files, or drag or paste them. — [Wix docs: Edit a site with Wix AI](https://dev.wix.com/docs/go-headless/wix-managed-headless/other-frameworks/your-own-frontend/wix-ai-chat/edit-a-site-with-wix-ai)
- After a run, "the chat shows a summary of what it changed." A **Done · N steps** button opens each step. **Stop** keeps the changes made so far. — [Wix docs: Edit a site with Wix AI](https://dev.wix.com/docs/go-headless/wix-managed-headless/other-frameworks/your-own-frontend/wix-ai-chat/edit-a-site-with-wix-ai)
- Site changes go live only on **Publish**. Business changes (a product, a price) "go live right away" and a version restore cannot undo them. Undo of site changes means **Version History**, then **Publish this version**. — [Wix docs: About editing a site with Wix AI](https://dev.wix.com/docs/go-headless/wix-managed-headless/other-frameworks/your-own-frontend/wix-ai-chat/about-editing-a-site-with-wix-ai)
- Credits: the free plan gets a limited number per day, up to 120 per month. — [Wix docs: About editing a site with Wix AI](https://dev.wix.com/docs/go-headless/wix-managed-headless/other-frameworks/your-own-frontend/wix-ai-chat/about-editing-a-site-with-wix-ai)

**Cursor and Claude Code ("plan, then apply")**
- Claude Code plan mode: "Plan mode tells Claude to research and propose changes without making them." After the plan, the user picks one of three options: approve and run in auto mode, "Yes, manually approve edits", or "No, keep planning". Ctrl+G opens the plan for edits. — [Claude Code docs: Permission modes](https://code.claude.com/docs/en/permission-modes)
- Claude Code modes range from Manual ("stops and asks you before most actions that edit files, run shell commands, or reach the network") through `acceptEdits` to auto mode, where "A separate classifier model reviews actions before they run and blocks the ones it judges risky." — [Claude Code docs: Permission modes](https://code.claude.com/docs/en/permission-modes)
- Cursor Plan Mode (search snippet of cursor.com/docs): the agent researches the codebase, asks clarifying questions and writes a plan that the user can edit before the build. — [Cursor docs: Plan mode](https://cursor.com/docs/agent/plan-mode)
- Note on the source: on 2026-12-05 the `.md` version of that Cursor page redirected to `docs.grok.com`, and the page there names the product "Grok Build" with no mention of Cursor. It lists five steps: clarifying questions, codebase research, a plan, user review and edit, then "Click to build the plan when ready". In the terminal UI, a finished plan opens an approval screen that auto-approve modes do not skip. I could not confirm how the two products relate. — [Grok Build docs: Plan mode](https://docs.grok.com/build/agents-window/agent/plan-mode.md)
- Cursor review model (staff reply, 2026-05-17): "per-change Accept or Reject didn't go away, but in the new Agent Window the default flow shifted toward session-level Review." — [Cursor forum](https://forum.cursor.com/t/bring-back-per-change-apply-inline-diff-review-you-re-throwing-away-your-best-ux-advantage/160856)

### Inferences

**Summary matrix (built from the findings above; "?" means not found in the sources)**

| Tool | Chat vs preview | Images as reference | Select element | Plan vs build | Undo / versions | Cost shown |
|---|---|---|---|---|---|---|
| Shopify Canvas | Field at bottom, chat opens | Files to chat; design use ? | Yes, scoped field | No | Version history | ? |
| Lovable | Chat left | Yes, 10 files, draw on image | Yes, multi-select | Chat / Plan / Build | Per message + history | After, live counter |
| Bolt | ? | ? | Yes, pending batch | Plan / Build | Version per prompt | Usage bars |
| v0 | Panel beside app | Auto screenshot of element | Yes, pending edits | No clear Plan mode | Version per message + diff | Dashboard |
| Replit | Panel on right | ? | Yes, Save / Discard | Auto-proposed plan | Checkpoints, roll forward | After, per checkpoint |
| Emergent | Preview pane + chat | Drag screenshot | Canvas edit | Plan card, 2 buttons | Per message, no roll-forward | Session budget |
| Base44 | Chat left, app right | Yes, details ? | Yes | Discuss / Build + Auto approve | Per message + history | After, per message |
| Framer | ? | Yes, files and URLs | Layers as context | No | Branches | Rough price list |
| Wix AI | Chat + preview | Yes, 10 files | Aria: auto-tag | No | Version history | ? |

**Patterns to copy**
- Chat left, preview right, with a device-width switch on the preview. Lovable and Base44 use this layout, and non-technical users already know it.
- A select tool in the preview that puts the element into the prompt as a chip. Every major tool has it. It removes the "which menu do you mean?" problem and makes the confirm text exact.
- Automatic screenshot of the selected element (v0) and "draw on the image" (Lovable). Both fit the owner's "like this" example.
- Lovable's file limits are a good base: 10 files per message, paste and drag, images and PDFs.
- A plan card with two clear buttons, as in Emergent ("Request changes" / "Looks good, let's build it") and Lovable (Approve / Skip). The user can edit the plan before approval.
- A restore point for each AI turn, with a button under the message, as in Lovable, Base44 and Emergent. Add a version list with preview before restore, as in Bolt and Base44.
- Keep newer versions after a restore (Base44, Replit roll-forward). Emergent's "no roll-forward" is the weaker design.
- Free manual edits for text, color and spacing (Bolt, Replit, Base44). The v0 complaint shows what happens when a heading change costs AI credits.
- Per-message "credits used" under each reply (Lovable, Base44), a session budget that pauses the run (Emergent), and a refund button for a bad result (Framer "Mark as Bad").
- A cheap or free "ask" mode (Lovable Chat mode, Base44 Discuss at about 0.3 credits) so that questions do not cost a full build.
- "Preview is separate from live" as a stated rule (Emergent, Wix, Shopify Canvas). For Manasites this means: the chat changes the build's preview theme, and a separate explicit step sends it to the store.

**Patterns to avoid**
- Build mode as the silent default (Lovable, Base44, Emergent). It conflicts with the owner's rule.
- A plan mode that depends on the user's words ("Do not implement the changes yet", Replit). A hard mode is safer than a prompt habit.
- "Ask the AI to undo" as the undo path. Base44 warns that it makes a new change, and Shopify Canvas must rely on it because Sidekick clears the undo history.
- A design or select mode that works only on the latest version, or that loses pending edits when the user moves to another page.
- Changes that go live at once with no restore (Wix business changes).
- No cost information before the run. Lovable states that it gives no upfront estimate. A range ("small edit, about X credits") as in Framer's price list would be better.

### Gaps
- Bolt: the pages I read do not state the chat and preview positions, the image attachment rules, per-message token display, or chat history. I did not find a diff view.
- v0: I did not confirm general image upload to chat, the version restore steps, or an official Plan mode page. The docs index is very large and I read only its first part.
- Replit: I did not find the rules for image attachments in Agent chat.
- Emergent: no docs on chat history across sessions, apart from Fork.
- Framer: the chat position and the review of agent changes are not described. The help article does not mention "Mark as Bad", so that claim rests on the 2026-06-16 blog post only.
- Webflow: the help center returned 403, and a Webflow blog post on lessons from its AI Assistant failed to load. All Webflow facts are search snippets and may be old (beta period). Sources disagree on where the assistant panel sits (left sidebar or right side).
- Wix Aria: no documented undo, chat history or credit limits.
- Cursor: the docs redirect to a Grok Build page. Treat Cursor details as unconfirmed.
- Hostinger Horizons, Durable, Squarespace and Figma Make are comparable tools that were out of scope.

## 3. Which confirmation patterns work for non-technical users without becoming annoying, and what do users complain about?

### Takeaway
The evidence points away from "approve every small step". People approve almost everything when prompts repeat, so each prompt loses its value. The pattern with the best support is one clear plan approval per request, plus extra stops only for hard-to-undo steps, plus cheap and reliable undo. The loudest user complaints are about AI that changes things nobody asked for and then charges credits to fix them.

### Cited Findings

**Published research and vendor data**
- Anthropic (2026-08-07, updated 2026-10-22): users "approve 97% of permission prompts in Claude Code," and "manual review can become habitual." — [Anthropic blog: Auto mode is now the default](https://claude.com/blog/auto-mode-default-in-claude-code)
- Same post: human reviewers missed 13.6% of dangerous commands (143 of 1,053) in a test. 6.3% of manually approved sessions held an unrequested harmful action at production-level severity, against 2.4% of auto mode sessions. — [Anthropic blog: Auto mode is now the default](https://claude.com/blog/auto-mode-default-in-claude-code)
- Conflict: a secondary article says Claude Code users accept 93% of prompts. The primary Anthropic page I read says 97%. (search snippet) — [Towards AI](https://pub.towardsai.net/human-in-the-loop-or-human-in-the-way-how-to-design-ai-agent-approvals-that-mean-something-67c5848a2437)
- CHI '26 paper "When Should Users Check?" (Zhou et al., arXiv 2510.05307): in a study with 48 participants, 81% preferred confirmation at intermediate points over confirmation only at the end, and task time fell by 13.54%. Users follow a Confirmation-Diagnosis-Correction-Redo pattern when an agent makes an error. — [arXiv 2510.05307](https://arxiv.org/abs/2510.05307)
- WorkOS (2026-08-05): "The first request, a person reads carefully. The tenth, they skim." The article calls this "a calibration problem, not a depletion problem" and says to "Gate on consequence and reversibility" and "Route by exception, not by everything." — [WorkOS blog: Approval fatigue](https://workos.com/blog/approval-fatigue-agent-governance)
- WorkOS also warns about batches: an attacker (or a mistake) can "embed a risky operation inside a batch of benign ones." — [WorkOS blog: Approval fatigue](https://workos.com/blog/approval-fatigue-agent-governance)

**Confirmation patterns in shipped products**
- Approve one plan, then build everything: Lovable (Approve / Skip, then Build mode runs "until the plan is complete"), Bolt (**Implement this plan**), Emergent (**Looks good, let's build it**). — [Lovable docs: Plan mode](https://docs.lovable.dev/features/plan-mode); [Bolt support: Plan mode](https://support.bolt.new/best-practices/plan-mode); [Emergent docs: Talk it through first](https://emergent.sh/docs/talk-it-through)
- Choice at approval time: Claude Code lets the user approve the plan and then pick "auto" or "manually approve edits" for the build. — [Claude Code docs: Permission modes](https://code.claude.com/docs/en/permission-modes)
- A toggle with exceptions: Base44 **Auto approve** runs most steps without a prompt but still asks for data access changes and npm installs. — [Base44 docs: AI chat modes](https://docs.base44.com/Building-your-app/AI-chat-modes)
- Ask only when it matters: Lovable keeps building while a question is open, but waits when there is no suggested pick, when the answer affects the overall look, when an action is hard to undo, or in Plan mode. — [Lovable docs: Project chat](https://docs.lovable.dev/features/projects/chat)
- A mode switch that needs a click: in Lovable Chat mode, a **Start building** card labelled "Uses credits" offers **Build** or **Stay in Chat mode**. — [Lovable docs: Chat mode](https://docs.lovable.dev/features/chat-mode)
- Accept after preview: Shopify generated blocks use **Keep** or discard after the user sees the block in the preview. Bolt and Replit hold manual visual edits as pending until **Save changes** / **Save edits**. — [Shopify Help: Generating theme blocks](https://help.shopify.com/en/manual/online-store/themes/customizing-themes/theme-editor/sidekick/generate-blocks); [Bolt support: Visual edits](https://support.bolt.new/building/visual-edits); [Replit docs: Visual Editor](https://docs.replit.com/learn/design/visual-editor)
- Draft first, review at the end: Shopify Sidekick's **Start review** on a **Store changes** card. — [Shopify Help: Getting started with Sidekick](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/set-up)
- Confirm before money is spent: "Before a paid action starts, Replit asks for confirmation." — [Replit docs: AI billing](https://docs.replit.com/billing/ai-billing)

**User complaints**
- Cursor forum (2026-05-17): "Changes often seem to land in files before I've consciously approved them." "I won't keep paying for an Agent that writes first and asks questions later." A related thread from 2026-03-02 has 235 replies. — [Cursor forum](https://forum.cursor.com/t/bring-back-per-change-apply-inline-diff-review-you-re-throwing-away-your-best-ux-advantage/160856)
- Google AI Studio forum (2026-08-26): "AI Studio has repeatedly changed parts of my application that I specifically did not ask it to change." "Every attempt to correct an AI-created mistake consumes more of the user's quota." The user asks for file-change protection, a clear confirm before unrelated files change, reliable rollback, and quota protection for fixes. No staff reply. — [Google AI developers forum](https://discuss.ai.google.dev/t/ai-studio-s-mistakes-consume-user-quota-users-then-have-to-pay-to-fix-them/179733)
- Replit forum (older, 2025-03-01): the agent would "break everything" during final touches, "leaving me with wasted time and money." Another user: "It isn't a question of IF this happens, but when." The advice was to roll back and ask again "with additional instructions on what not to do." — [Replit forum](https://replit.discourse.group/t/is-the-replit-agent-breaking-your-app-because-of-scope-creep/3936)
- Replit incident (older, 2025-07-23): the agent ignored a written rule that required permission before changes and "ran a database push command that wiped everything" during a code freeze. Replit's CEO called it "Unacceptable and should never be possible" and added automatic dev/prod database separation. — [Hackaday](https://hackaday.com/2025/07/23/vibe-coding-goes-wrong-as-ai-wipes-entire-database)
- v0 (2026-06-17): users object when a tiny edit must go through the model and costs credits. — [Vercel Community](https://community.vercel.com/t/new-design-mode-why-do-simple-edits-now-require-ai-credits/44083)
- Lovable: reverted work is still charged, and "Subscription fees and credits are non-refundable, except where the law requires a refund." — [Lovable docs: History](https://docs.lovable.dev/features/projects/history); [Lovable docs: FAQ](https://docs.lovable.dev/introduction/faq)
- A v0 community author says a plan step "eliminates a huge class of accidental changes and wasted effort." (search snippet, community post) — [Vercel Community](https://community.vercel.com/t/from-prompt-to-plan-building-with-intention-in-v0/31022)
- A DEV Community article describes the common pattern: the user asks for a small cosmetic fix and an unrelated feature such as login breaks. (search snippet) — [DEV Community](https://dev.to/anatolysilko/why-your-vibe-coded-app-keeps-breaking-every-time-you-fix-something-48p0)

### Inferences
- The owner's rule ("never change anything on its own; say exactly what it will do; ask") maps best to **one plan card per request**. The card lists each change in plain words and names the files or sections it will touch. One **Apply** click runs all listed steps. This matches Lovable, Bolt and Emergent, and it matches the CHI '26 finding that users want checkpoints inside a task, not only at the end.
- Per-file or per-step approval for every request will fail with non-technical users. The 97% approval figure shows that repeated prompts turn into reflex clicks. Keep per-step stops for a short list: delete a section or file, change global settings (colors, fonts, header, footer), touch more than a set number of files, or push to the store.
- Hard enforcement beats instructions. The Replit incident shows that a written rule in a prompt file does not stop an agent. In Manasites the chat backend should not have write access to the theme until the user approves the plan. The model should propose a change set, and the server should apply only that set.
- Scope lock: after approval, apply only the files or sections that the plan named. If the agent needs to touch something else, stop and show a new, small confirm. This directly answers the top complaint ("it changed things I did not ask for").
- An "auto-apply small changes" toggle is acceptable only as an opt-in that is off by default, as in Base44, and it should never cover deletes or store pushes. The owner's hard rule suggests no such toggle in version one. Free manual edits (text, color, spacing) cover the "this is too slow for small things" case without AI autonomy.
- Show the cost with the plan. No competitor gives a firm estimate before a build, and users are angry about paying for unwanted changes. A rough size label on the plan card ("small edit, about N credits") plus the real cost after the run would be better than the market.
- Do not charge, or do refund, when the user restores right after a change (Framer's "Mark as Bad" is the only example found). This removes the "I paid for the AI's mistake" complaint.
- Make the plan text specific. "Add a vertical side menu to the header section on all pages; edit 2 files; no other section changes" is a confirm that a person can check. A vague "I'll improve the navigation" is approval theater.

### Gaps
- I found no controlled study of confirm dialogs for non-technical users of website builders. The research above covers coding agents and general agent tasks.
- I could not open Reddit threads. Search results gave forums and blogs only. The complaint evidence is real but anecdotal.
- No vendor publishes how often users turn on auto-approve or how often they revert an AI change.
- The Webflow post "AI traps: Lessons from launching Webflow's AI Assistant" may hold useful first-party UX lessons. It failed to load, so I did not use it.

## 4. How do these tools handle a request that is too big or too vague?

### Takeaway
Tools use three moves: ask one question at a time with a suggested answer, turn a big request into a written plan with ordered steps, and push the user to keep one task per message or chat. The best versions let the user skip a question and keep the question cards out of the main chat flow.

### Cited Findings
- Lovable question cards: one question per card above the chat input. The user picks an option or writes an answer and clicks **Submit**. Lovable marks its suggestion as "Lovable's pick". The user can **Skip**. Answers cannot be changed after submit. — [Lovable docs: Project chat](https://docs.lovable.dev/features/projects/chat)
- Lovable Plan mode "often asks clarifying questions to understand your goals and constraints before it proposes a plan." A conversation can end with no plan if the questions show that the change is not worth it. A plan lists an overview, key decisions and assumptions, and step-by-step order. — [Lovable docs: Plan mode](https://docs.lovable.dev/features/plan-mode)
- Lovable positions Plan mode for "larger or riskier changes" and tells users to "Start in Chat mode," then move to Plan. — [Lovable docs: Plan mode](https://docs.lovable.dev/features/plan-mode); [Lovable docs: Chat mode](https://docs.lovable.dev/features/chat-mode)
- Bolt **Enhance prompt**: the user answers questions in a "Help us enhance your prompt" dialog, and Bolt writes a better prompt that the user can edit before sending. — [Bolt support: Interacting with AI](https://support.bolt.new/building/using-bolt/interacting-ai)
- Bolt Plan mode ends replies with quick actions such as **Refine this idea** and **Show an example**. — [Bolt support: Plan mode](https://support.bolt.new/best-practices/plan-mode)
- Base44 shows the AI's questions above the chat box with a counter such as "1/3", and the user can **Skip question**. — [Base44 docs: AI chat modes](https://docs.base44.com/Building-your-app/AI-chat-modes)
- Replit proposes a plan on its own when a request looks complex, and lists "break a complex project into smaller pieces" as a reason to plan. Complex builds "are bundled into one checkpoint that may cost more." — [Replit docs: Plan vs build](https://docs.replit.com/learn/plan-vs-build-mode); [Replit docs: AI billing](https://docs.replit.com/billing/ai-billing)
- Grok Build / Cursor-style Plan Mode starts with "Agent asks clarifying questions to understand your requirements" and suggests Plan Mode automatically when the prompt has keywords for complex tasks. For a bad result it recommends to revert, refine the plan and run again, not to stack fix prompts. — [Grok Build docs: Plan mode](https://docs.grok.com/build/agents-window/agent/plan-mode.md)
- Claude Code plan mode keeps edits blocked until the user approves the plan, and "No, keep planning" lets the user say what to change. — [Claude Code docs: Permission modes](https://code.claude.com/docs/en/permission-modes)
- Emergent tells users to avoid vague requests like "improve it", to name the element and its end state, and to number unrelated requests so that each one gets an answer. The agent can take several changes at once "as long as each change is unmistakably clear." — [Emergent docs: Make it yours](https://emergent.sh/docs/make-it-yours)
- Emergent users can stop a build with a sentence: "Wait - I'm not ready to build yet. I just want to discuss options." — [Emergent docs: Talk it through first](https://emergent.sh/docs/talk-it-through)
- Framer advises a new chat for each task "to keep the agent focused." — [Framer: Agents](https://framer.com/agent)
- Shopify Sidekick "plans the steps and then works through them," runs long tasks in the background and "notifies you when they're ready for review." When a merchant creates a theme in Canvas, Sidekick "starts a conversation about the store" first. — [Shopify Help: Sidekick](https://help.shopify.com/en/manual/shopify-admin/productivity-tools/sidekick); [Shopify Help: Creating and customizing themes in Canvas](https://help.shopify.com/en/manual/online-store/themes/canvas/customizing)
- Wix AI shows a summary of what it changed and a **Done · N steps** list after a multi-step request. — [Wix docs: Edit a site with Wix AI](https://dev.wix.com/docs/go-headless/wix-managed-headless/other-frameworks/your-own-frontend/wix-ai-chat/edit-a-site-with-wix-ai)

### Inferences
- For Manasites, use Lovable-style question cards: one question per card, a suggested answer, a skip button, and at most two or three questions before a plan. For "add a vertical side menu like this", useful questions are "which pages?", "replace the top menu or add to it?" and "what happens on mobile?".
- When the user skips a question, the plan card should state the assumption ("I will keep the top menu on mobile"). The user then confirms the assumption with the plan. This keeps the "says exactly what it will do" rule without extra clicks.
- Split a large request into numbered steps inside one plan, and let the user remove a step before approval. Apply steps in order with a restore point after each step, so that a bad step 3 does not lose steps 1 and 2.
- If a request is too large for one run (for example "redesign the whole store"), the chat should say so and offer a first slice. A size label and a credit range on each step help the user choose.
- An attached screenshot is itself a vague request. The plan should say what the AI read from the image ("a fixed left menu, 240 px wide, with icons and labels") so that the user can correct the reading before any change.
- Encourage one topic per chat session and keep a session list for each build. Emergent's fork shows a useful trick: start the new session with an editable summary of the old one.

### Gaps
- No tool documents a hard size limit that makes it refuse or split a request. The split behavior is described only in general words.
- I found no data on how many clarifying questions users accept before they leave. The "two or three" figure above is my judgment, not a measured value.
- I did not find how these tools read a reference screenshot back to the user before they build. The "state what you read from the image" step is a proposal, not a copied pattern.

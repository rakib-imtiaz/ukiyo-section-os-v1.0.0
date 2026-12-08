# Supply chain review - Manasites (themebot-desktop)

Date: 2026-12-05. Method: Trail of Bits supply-chain-risk-auditor (collect.py + render.py) plus manual checks of package-lock.json and public npm metadata. Read-only: nothing installed, updated or edited. Plain advisory lookups (osv-scanner, npm audit) are out of scope; advisory data below comes from the collector only to place packages in the table.

## Scope facts
- One lockfile, `package-lock.json`: 654 packages (44 direct, 572 registry-verified transitive checked for advisories).
- `cloud/`, `engine/`, `server/` and `desktop/` have NO own `package.json`. They are not workspaces. All runtime code in them uses the root `dependencies`. Runtime and dev split therefore is only the root `dependencies` (27) vs `devDependencies` (17).
- Server, Cloud and engine run through `tsx` at runtime (`node --import tsx ...`), so `tsx` and `esbuild` are runtime-critical, not build-only. Also `tailwindcss`, `@tailwindcss/vite`, `react`, `remotion`, `@fontsource/*` sit in `dependencies` although they are UI/build items.
- No dependency comes from a git URL or tarball. All `resolved` URLs are `registry.npmjs.org`.
- No `sharp`, `stripe` SDK, `jimp` or `@napi-rs/canvas` in the tree. Stripe is called with plain HTTP (`cloud/src/billing/stripe-api.ts`), so there is no Stripe SDK risk today.
- `gh` is not installed or authenticated on this host. The collector hit the GitHub rate limit: archived-repo and maintenance checks are unassessable for 25 of 44 direct packages. The notes below fill the gap for the packages that matter with npm registry metadata. Unassessable is not evidence of risk.

## Install-time scripts (whole tree, from lockfile `hasInstallScript`)
| Package | Version | Scope | What it does |
|---|---|---|---|
| node-pty | 1.1.0 | runtime (desktop + terminal) | `node scripts/prebuild.js \|\| node-gyp rebuild`. Uses a prebuild, else compiles native code. |
| esbuild | 0.28.1 | runtime via tsx | postinstall checks the platform binary (optional dep per platform). |
| electron-winstaller | 5.4.0 | dev | Windows installer build. |
| fsevents | 2.3.2, 2.3.3 | optional, macOS only | native build. |
- Only 5 of 654 packages run scripts. `npm ci --ignore-scripts` is viable for the web server and Cloud, with two follow-ups: run `npm rebuild node-pty` only where the terminal feature is needed, and confirm esbuild still finds its platform binary (it ships it as an optional dependency, so it should). The Dockerfile should use `--ignore-scripts` for the Cloud image if node-pty is not needed there.
- Electron 44 downloads its binary lazily through `install-electron` (not an install script). The download happens at first run or in the desktop build step, from GitHub releases via `@electron/get`. Pin the checksum step in CI.
- Playwright does not download a browser at install. `server/browser.ts` (line ~623) spawns `playwright install chromium` at runtime. This is a runtime download of a native binary from Playwright's CDN, on the server host.

## Direct dependencies - judgment on the weak spots
- `archiver` 7.0.1: single publisher (ctalkington); latest is 8.0.0 and the registry last changed 2026-05-08. Used for zip output. Moderate abandonment risk. Candidate replacements (judgment): `yazl` or `fflate`, both on the registry.
- `dotenv` 16.6.1: two majors behind (latest 18.0.10). Low risk, update at leisure.
- `tsx` 4.23.0: single human maintainer (hirokiosame), and it runs ALL server code. Compromise means code execution on the server. Pin exact version.
- `ws` 8.21.1: single human publisher (lpinca), 446M downloads per week. Collector lists 1 advisory at this version. Update to latest 8.x.
- `@modelcontextprotocol/sdk` 1.29.0: 6 advisories at this version, and it pulls `hono` (14 advisories) and `@hono/node-server` (3) into production. Ranges are caret: `^1.17.5`.
- `zod` 3.25.76: 1 advisory; `zod-to-json-schema` single publisher.
- `node-pty` 1.1.0: Microsoft-owned (3 maintainers incl. microsoft1es), healthy. Risk is the native build, not abandonment.
- `playwright` 1.61.1: Microsoft org publishers (5), healthy. Latest is 1.65.2, so 4 minors behind.
- `@xterm/*`: single publisher (tyriar), who also publishes node-pty. Low-moderate.
- `pg` (brianc), `clsx` (lukeed), `class-variance-authority` (joebell93), `remotion` / `@remotion/player` (jonny): single publisher each. These are normal for the ecosystem; clsx and cva are tiny and could be inlined if risk matters.
- Dev: `electron` 44.5.1 (1 advisory), `vite` 7.3.6 (5 advisories), `vitest` 3.2.7 (1 advisory). `electron-builder`/`electron-updater` score 9/10 on checked-in binaries. `electron-updater` ships in the desktop app at runtime in practice even though it sits in devDependencies; move it to `dependencies` or confirm the packager bundles it.
- Loose ranges: every dependency uses `^`. Security-critical ones that a lockfile alone protects: `tsx`, `ws`, `pg`, `express`, `@anthropic-ai/sdk`, `@modelcontextprotocol/sdk`, `playwright`, `node-pty`. The lockfile pins versions for `npm ci`; the risk appears only when someone runs `npm install` or `npm update`. Use `npm ci` in Docker and CI, and consider `save-exact=true` in `.npmrc`.

## Riskiest packages
| Name | Version | Runtime / dev | Risk | Suggested action |
|---|---|---|---|---|
| @modelcontextprotocol/sdk | 1.29.0 | runtime | 6 advisories; drags hono (14) and @hono/node-server (3) into production; caret range | Upgrade to latest 1.x; check whether hono is reachable (HTTP transport only) |
| tsx | 4.23.0 | runtime (runs all server code) | Single human maintainer; executes on prod server | Pin exact; consider compiling to JS (esbuild already present) so prod does not need tsx |
| esbuild | 0.28.1 | runtime via tsx | Install script plus native binary; single-vendor (evanw) | Keep; use `--ignore-scripts` and verify binary |
| node-pty | 1.1.0 | runtime (desktop/terminal) | Install-time `node-gyp rebuild` fallback; native code | Keep in desktop only if possible; `--ignore-scripts` in Cloud image |
| playwright | 1.61.1 | runtime | Downloads Chromium at runtime; becomes a screenshot service for the chat feature; 4 minors behind | Update; pre-bake Chromium in the Docker image; run as non-root with sandbox; pin browser path |
| ws | 8.21.1 | runtime | 1 advisory; single publisher | Update to latest 8.x |
| zod | 3.25.76 | runtime | 1 advisory; used to validate all upload and chat input | Update within 3.x |
| hono (transitive via MCP SDK) | 4.12.29 | runtime | 14 advisories | Fix through the SDK upgrade, or override |
| fast-uri, ip-address, brace-expansion, qs, body-parser, cross-spawn (transitive) | see lockfile | runtime | Advisories at locked versions | Use `npm audit` owner's list; override where safe |
| archiver | 7.0.1 | runtime | Single publisher; major version behind; last registry change 2026-05 | Plan move to 8.x or fflate |
| electron | 44.5.1 | dev (ships in desktop) | 1 advisory; runtime binary download | Update to patched 44.x; keep fuses on (already in tree) |
| vite | 7.3.6 | dev | 5 advisories (dev server) | Update; never expose the dev server |
| electron-updater | 6.8.9 | dev but ships in app | Misclassified; auto-update path is high value to attackers | Move to dependencies; sign releases; verify update feed |
| tar / undici (transitive) | 7.5.22 / 6.29.0, 7.30.0 | dev | Many advisories; build hosts only | Fix on next electron-builder bump |
| @types/* (7 packages) | various | dev | All published under one "types" account | Low; no action |

## New feature impact (image upload, headless Chrome, Stripe)
- Image resize and re-encode: `sharp` is not present. Adding it brings a native install (prebuilt binaries via `@img/sharp-*` optional packages, downloaded by npm; falls back to libvips build). Maintainer: lovell (single human, per npm). Version 0.35.6 on the registry. It is widely used and actively released. Alternatives that avoid native code: `fflate`/`pngjs` plus browser-side re-encoding. Suggested approach: re-encode in the browser with canvas (drops EXIF and polyglot payloads) and re-validate on the server with magic-byte checks; if `sharp` is added, pin exact, use `--ignore-scripts` with a platform install of `@img/sharp-*`, and set `sharp.limitInputPixels`.
- Headless Chrome: `playwright` is already a runtime dependency and already launches Chromium (`server/browser.ts`). The new feature leans harder on it. Risks: the runtime `playwright install chromium` download, a sandbox disabled in Docker (check launch args), and rendering untrusted user pages. Pre-bake the browser in the image, and block private network ranges for screenshot targets.
- Stripe: no SDK. Existing HTTP client in `cloud/src/billing/stripe-api.ts` avoids a dependency. The official `stripe` package (23.2.0, owner: stripe-bindings bot account, org-run) is a low-risk choice if the team wants it; the current approach adds no supply chain risk. Verify webhook signatures with `crypto` as now.
- `@anthropic-ai/sdk` and `@modelcontextprotocol/sdk` take image and tool payloads: both caret ranges; update with the lockfile only.

## Limits of this review
- Archived/maintenance/CI-scorecard checks: 25 of 44 packages unassessable (GitHub rate limit, no `gh` login). Run `gh auth login` and re-run the collector to complete.
- Publisher concentration: 24 packages publish from CI with provenance, so the publisher set is not observable.
- Transitive packages: advisories only. No maintainer or install-script review beyond the lockfile flags above.
- Raw outputs: collector report and findings JSON were written to the session scratchpad, not the repo.

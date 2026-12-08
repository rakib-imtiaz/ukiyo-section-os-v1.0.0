# Scanner results (Semgrep, OSV-Scanner, npm audit), 2026-12-05

Raw JSON stays in the session scratchpad. Matched source lines are left out on purpose (no secret values).

## Semgrep

Rules: p/typescript, p/nodejs, p/javascript, p/secrets, p/owasp-top-ten, p/command-injection, p/jwt, p/xss. Paths: server, cloud/src, engine/src, src, desktop, scripts, deploy, templates/factory (tests excluded).

Results: 4. Errors: 3.

### typescript.react.security.react-insecure-request.react-insecure-request (ERROR, 2 hits)

Unencrypted request over HTTP detected.

- `scripts\site\capture.mjs:46`
- `scripts\site\capture.mjs:48`

### javascript.node-crypto.security.gcm-no-tag-length.gcm-no-tag-length (ERROR, 1 hits)

The call to 'createDecipheriv' with the Galois Counter Mode (GCM) mode of operation is missing an expected authentication tag length. If the expected authentication tag length is not specified or otherwise checked, the application might be tricked into verifying a shorter-than-expected authenticatio

- `server\security.ts:42`

### problem-based-packs.insecure-transport.js-node.bypass-tls-verification.bypass-tls-verification (WARNING, 1 hits)

Checks for setting the environment variable NODE_TLS_REJECT_UNAUTHORIZED to 0, which disables TLS verification. This should only be used for debugging purposes. Setting the option rejectUnauthorized to false bypasses verification against the list of trusted CAs, which also leads to insecure transpor

- `server\db.ts:117`

## OSV-Scanner (root package-lock.json)

Vulnerable packages: 29.

| Package | Version | Advisories | Severity | Max CVSS | IDs (first 6) |
|---|---|---|---|---|---|
| tinypool | 1.1.1 | 2 | CRITICAL | 9.5 | GHSA-5gmw-xhrv-c9v3 GHSA-85c8-ppgw-ccpr |
| cross-spawn | 7.0.6 | 2 | CRITICAL,HIGH | 9.2 | GHSA-ghv9-86vm-4v8m GHSA-m6qr-m48x-3xhh |
| shell-quote | 1.9.0 | 1 | CRITICAL | 9.2 | GHSA-pqg4-j6r4-53mv |
| proxy-addr | 2.0.7 | 1 | CRITICAL | 9.1 | GHSA-jqcg-44mw-7w3h |
| source-map-js | 1.2.1 | 1 | HIGH | 8.7 | GHSA-68fv-2mgg-jv7q |
| @modelcontextprotocol/sdk | 1.29.0 | 6 | HIGH,MODERATE | 8.6 | GHSA-22jm-h49p-29qw GHSA-46jr-4wx8-v453 GHSA-6prh-2h8m-c8cw GHSA-6qxp-vccf-f47h GHSA-f897-62hf-6gxq GHSA-rvq5-wwqv-78pq |
| nanoid | 3.3.15 | 2 | HIGH | 8.2 | GHSA-28wg-ghj8-5hjv GHSA-2v37-7h3g-55p8 |
| zod | 3.25.76 | 1 | HIGH | 8.2 | GHSA-mrhx-c7xc-m3w5 |
| ip-address | 10.2.0 | 8 | HIGH,MODERATE | 7.7 | GHSA-22jq-vg5j-6vgg GHSA-2vr4-cq9g-pvrc GHSA-4xrf-jv44-h6hh GHSA-h3mg-xc3c-68pw GHSA-j6r3-76f7-8jcv GHSA-mwp4-54f8-5fhr |
| body-parser | 2.3.0 | 1 | HIGH | 7.5 | GHSA-27r3-jxmh-p828 |
| brace-expansion | 2.1.2 | 5 | HIGH,MODERATE | 7.5 | GHSA-6j4f-fj2g-mc7p GHSA-mh99-v99m-4gvg GHSA-q2hr-2g5m-vwhr GHSA-qhr7-859c-m2p7 GHSA-rgw5-rvv9-x895 |
| browserslist | 4.28.6 | 2 | HIGH | 7.5 | GHSA-73wf-gq98-2v4g GHSA-c83g-rgw3-j3cx |
| fast-uri | 3.1.3 | 12 | HIGH,LOW,MODERATE | 7.5 | GHSA-333x-w4r6-6crp GHSA-5jgf-p345-68v8 GHSA-7p8r-x3mc-p8w7 GHSA-f65p-4m7j-42xc GHSA-fph4-wmhf-6fwf GHSA-hrr3-gc8f-f4qj |
| postcss | 8.5.17 | 2 | HIGH,MODERATE | 7.5 | GHSA-fxqj-rqcc-2cmp GHSA-r28c-9q8g-f849 |
| undici | 6.29.0 | 5 | HIGH,MODERATE | 7.5 | GHSA-2m5v-pch6-74hx GHSA-4qv8-2p9j-2685 GHSA-9fm3-97px-rjf6 GHSA-qrxm-fqhp-jwvm GHSA-xjj6-f33q-929c |
| undici | 7.30.0 | 8 | HIGH,MODERATE | 7.5 | GHSA-2m5v-pch6-74hx GHSA-4qv8-2p9j-2685 GHSA-4w7w-5xrc-9h26 GHSA-55wc-3pg8-jfw6 GHSA-9fm3-97px-rjf6 GHSA-f72v-6w45-q472 |
| vite | 7.3.6 | 5 | HIGH,LOW,MODERATE | 7.5 | GHSA-587h-7wmj-h5pm GHSA-698v-4r3x-3vcv GHSA-9jrq-w75r-8gcw GHSA-r825-w8mm-5pxw GHSA-rq7h-c2jc-7f22 |
| ws | 8.21.1 | 1 | HIGH | 7.5 | GHSA-37g9-w4hg-h9qr |
| electron | 44.5.1 | 1 | HIGH | 7.4 | GHSA-jr5w-w6x2-84p9 |
| tar | 7.5.22 | 20 | HIGH,MODERATE | 7.2 | GHSA-25mm-r35j-6hgm GHSA-3wwj-8j6r-q339 GHSA-4pf9-5fpx-xmr6 GHSA-6wwr-g865-f46r GHSA-72fp-85cc-g945 GHSA-7c32-79xj-j3jp |
| minimatch | 10.2.6 | 2 | MODERATE | 6.9 | GHSA-c859-jr93-m5j4 GHSA-g3hv-75wg-m249 |
| minimatch | 9.0.9 | 2 | MODERATE | 6.9 | GHSA-c859-jr93-m5j4 GHSA-g3hv-75wg-m249 |
| baseline-browser-mapping | 2.10.43 | 1 | MODERATE | 6.6 | GHSA-w5vr-8v7q-w6rv |
| hono | 4.12.29 | 14 | LOW,MODERATE | 6.5 | GHSA-3gg2-335m-rxc6 GHSA-46wx-v44x-9hh2 GHSA-4h7h-rv7c-7m2v GHSA-4m76-xfj5-7975 GHSA-54fx-42gc-7vw4 GHSA-5r4p-p66f-jhc7 |
| glob | 10.5.0 | 1 | MODERATE | 6.3 | GHSA-3g3m-2fjr-6pw4 |
| qs | 6.15.3 | 3 | MODERATE | 6.3 | GHSA-4mjr-xmp4-gh2g GHSA-6pq8-jhm2-2vcw GHSA-x5fp-wj9c-mxmx |
| @hono/node-server | 1.19.14 | 3 | MODERATE | 5.9 | GHSA-frvp-7c67-39w9 GHSA-jpvv-r467-5p4w GHSA-rmxm-3fg6-px4f |
| @vitest/mocker | 3.2.7 | 2 | MODERATE | 5.9 | GHSA-82fw-gwwq-j7x9 GHSA-qxg6-89mg-rqv8 |
| vitest | 3.2.7 | 1 | MODERATE | 5.9 | GHSA-82fw-gwwq-j7x9 |

## npm audit

Totals: {"info": 0, "low": 0, "moderate": 19, "high": 15, "critical": 6, "total": 40}

| Package | Severity | Direct | Fix available | Range | Via |
|---|---|---|---|---|---|
| concurrently | critical | True | True | 9.2.3 - 9.2.4 || 10.0.0 - 10.0.5 | shell-quote |
| cross-spawn | critical | False | True | 7.0.0 - 7.1.0 | cross-spawn: Command injection on Windows when spawning batch files; cross-spawn: Argument injection on Windows via backslashes before a do; cross-spawn: Comman |
| proxy-addr | critical | False | True | 1.1.0 - 2.0.7 | proxy-addr vulnerable to IP spoofing via IPv4-mapped IPv6 trust subnet |
| shell-quote | critical | False | True | 1.8.4 - 1.10.0 | shell-quote: `quote()` command injection via a line terminator in a to |
| tinypool | critical | False | vitest@5.1.2 (major) | <=2.1.1 | Tinypool: Prototype Pollution gadget in worker options leads to Remote; Tinypool: Prototype Pollution Gadget to RCE in run() options |
| vitest | critical | True | vitest@5.1.2 (major) | 0.0.95 - 4.1.10 | @vitest/mocker; Vitest: Path Traversal / Arbitrary File Read via @vitest/mocker Redire; tinypool |
| @modelcontextprotocol/sdk | high | True | True | <=1.31.0 | MCP TypeScript SDK: Experimental tasks were not tied to the session th; MCP TypeScript SDK: One HTTP request within the default size limit cou; MCP TypeScript S |
| body-parser | high | False | True | 2.0.0 - 2.3.0 | body-parser vulnerable to Denial of Service via trailing bytes after a |
| brace-expansion | high | False | True | 2.0.0 - 2.1.6 | brace-expansion: DoS via unbounded expansion length causing an out-of-; brace-expansion: DoS via unbounded intermediate arrays, bypassing the ; brace-expansion: |
| browserslist | high | False | True | <=4.28.6 | Browserslist: Unbounded memory growth (no cache eviction) via distinct; Browserslist: Uncaught crash / prototype write via untrusted browsersl |
| electron | high | True | True | 44.0.0-alpha.1 - 44.9.0 | Electron: Mitigation for compromised eMudhra intermediate certificates |
| fast-uri | high | False | True | 3.0.0 - 3.1.8 | fast-uri vulnerable to host confusion via literal backslash authority ; fast-uri vulnerable to host confusion via backslash authority introduc; fast-uri vulnera |
| ip-address | high | False | True | <=10.7.3 | ip-address: Address4 decodes leading-zero octets as decimal while reso; ip-address: a CIDR suffix on the parsed address suppresses special-use; ip-address: misc |
| nanoid | high | False | True | <=3.3.17 | nanoid: non-secure generators can loop indefinitely with negative size; nanoid: custom generators can loop indefinitely when size is zero |
| postcss | high | False | True | <=8.5.22 | PostCSS: incomplete fix of GHSA-6g55-p6wh-862q — attacker-controlled s; PostCSS: Path Traversal in Previous Source Map Auto-Loading (sourceMap |
| source-map-js | high | False | True | 1.0.0 - 1.2.1 | source-map-js allows event-loop denial of service through indexed sour |
| tar | high | False | True | <=8.0.1 | node-tar UnpackSync never completes sync-stream extraction after any f; node-tar: Symlink containment bypass via nested symlink + '..' (lexica; node-tar: Symlin |
| undici | high | False | True | 4.0.0 - 6.29.0 || 7.0.0 - 7.30.0 | undici vulnerable to Denial of Service via unbounded memory in the Eve; undici vulnerable to Denial of Service via unbounded memory in the Eve; undici vulnerabl |
| vite | high | True | True | 7.0.0 - 7.3.6 | launch-editor: escapeCmdArgs() omits % escaping on Windows; launch-editor: Editor CLI flag misinterpretation causing arbitrary com; launch-editor: `fs.existsSyn |
| ws | high | True | True | 8.0.0 - 8.22.2 | ws: Memory exhaustion DoS via unbounded automatic pong responses |
| zod | high | True | zod@4.6.7 (major) | <4.6.6 | Zod can exhaust memory while validating oversized constrained collecti |
| @electron/asar | moderate | False | electron-builder@25.1.0 (major) | 3.2.1 - 4.3.1 | glob |
| @electron/universal | moderate | False | electron-builder@25.1.0 (major) | 1.3.2 - 3.0.3 | @electron/asar; minimatch |
| @hono/node-server | moderate | False | True | <=2.1.2 | Node.js Adapter for Hono: Path traversal in `serve-static` on Windows ; @hono/node-server: `serveStatic` decodes the request path a second tim; @hono/node-serve |
| @vitest/mocker | moderate | False | vitest@5.1.2 (major) | <=4.1.11 | Vitest: Path Traversal / Arbitrary File Read via @vitest/mocker Redire; Vitest: Code injection via unauthenticated manual mock registration |
| app-builder-lib | moderate | False | electron-builder@25.1.0 (major) | 24.13.4-alpha.0 - 27.0.0-alpha.15 | @electron/asar; @electron/universal; dmg-builder; electron-builder-squirrel-windows; minimatch |
| archiver | moderate | True | archiver@8.0.0 (major) | 7.0.0 - 7.0.1 | archiver-utils; zip-stream |
| archiver-utils | moderate | False | archiver@8.0.0 (major) | >=5.0.1 | glob |
| baseline-browser-mapping | moderate | False | True | >=2.0.0 <2.11.0 | baseline-browser-mapping process termination on invalid input causes d |
| dmg-builder | moderate | False | electron-builder@25.1.0 (major) | 24.13.4-alpha.0 - 25.0.6 || 25.1.2 - 27. | app-builder-lib |
| electron-builder | moderate | True | electron-builder@25.1.0 (major) | 19.25.0 || 24.13.4-alpha.0 - 25.0.6 || 2 | app-builder-lib; dmg-builder |
| electron-builder-squirrel-windows | moderate | False | True | 24.13.4-alpha.0 - 25.0.6 || 25.1.2 - 27. | app-builder-lib; electron-winstaller |
| electron-winstaller | moderate | False | True | >=3.0.0 | @electron/asar; temp |
| glob | moderate | False | archiver@8.0.0 (major) | <=14.0.5 | Glob: AbortSignal cancellation bypass allows post-timeout filesystem t; Glob: Absolute `ignore` pattern silently bypassed when `root`/`cwd` pa; minimatch |
| hono | moderate | False | True | <=4.13.15 | Hono: ReDoS in CORS middleware via Access-Control-Request-Headers; Hono: `memo()` retains SSR output across requests, leading to cross-us; Hono: Proxy Helper do |
| minimatch | moderate | False | archiver@8.0.0 (major) | 7.0.0 - 11.0.7 | minimatch has potential denial of service via globparts amplification; minimatch: minimatch.escape() output matches more or less than the lit |
| qs | moderate | False | True | 2.2.5 - 6.16.0 | qs array-limit bypass via bracket-key comma parsing; qs: Denial of Service via Attacker Controlled isBuffer; qs : qs.stringify with arrayFormat 'comma' throws a |
| rimraf | moderate | False | True | 2.3.0 - 3.0.2 || 4.2.0 - 6.1.3 | glob |
| temp | moderate | False | True | >=0.8.4 | rimraf |
| zip-stream | moderate | False | True | 6.0.0 - 6.0.1 | archiver-utils |

// Guards the least-privilege manifest and the places that must stay in sync with the app.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkManifest, extensionIdFromKey, EXTERNAL_MATCHES } from '../scripts/manifest-rules.mjs';
import { ALLOWED_ORIGINS } from '../lib/protocol.js';
import { REQUIRED_SCOPES } from '../lib/scopes.js';
import { STEPS } from '../lib/progress.js';
import { CONNECT_STEPS, DEV_EXTENSION_ID, PORT_NAME as APP_PORT_NAME, PORT_NAMES as APP_PORT_NAMES } from '../../src/hosted/extensionConnect';
import { PORT_NAME, PORT_NAMES } from '../lib/protocol.js';

const extRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.join(extRoot, '..');
const manifest = JSON.parse(readFileSync(path.join(extRoot, 'manifest.json'), 'utf8'));

describe('manifest.json', () => {
  it('passes the least-privilege rules', () => {
    expect(checkManifest(manifest)).toEqual([]);
    expect(manifest.permissions).toEqual(['scripting']);
    expect(manifest.permissions).not.toContain('tabs');
    expect(manifest.permissions).not.toContain('storage');
  });

  it('the rules catch a broadened manifest', () => {
    expect(checkManifest({ ...manifest, permissions: ['scripting', 'tabs', 'storage'] })).toHaveLength(2);
    expect(checkManifest({ ...manifest, host_permissions: ['<all_urls>'] }).length).toBeGreaterThan(0);
    expect(checkManifest({ ...manifest, externally_connectable: { matches: ['https://*/*'] } }).length).toBeGreaterThan(0);
    expect(checkManifest({ ...manifest, externally_connectable: { ...manifest.externally_connectable, ids: ['*'] } }).length).toBeGreaterThan(0);
    expect(checkManifest({ ...manifest, content_scripts: [{ matches: ['https://dev.shopify.com/*'], js: ['x.js'] }] }).length).toBeGreaterThan(0);
  });

  it('externally_connectable matches the origins the code re-checks', () => {
    expect(manifest.externally_connectable.matches).toEqual(EXTERNAL_MATCHES);
    expect(EXTERNAL_MATCHES.map((m) => m.replace(/\/\*$/, ''))).toEqual(ALLOWED_ORIGINS);
  });

  it('the dev key gives the id the web app expects', () => {
    expect(extensionIdFromKey(manifest.key)).toBe(DEV_EXTENSION_ID);
  });

  it('references files that exist', () => {
    const files = [manifest.background.service_worker, manifest.action.default_popup, ...Object.values(manifest.icons), 'content/driver.js'];
    for (const file of files) expect(statSync(path.join(extRoot, file)).isFile(), file).toBe(true);
  });
});

describe('kept in sync with the app', () => {
  it('scopes equal AUTOPILOT_SCOPES (server) and SCOPES (store keys guide)', () => {
    const routes = readFileSync(path.join(repoRoot, 'server', 'factory', 'routes.ts'), 'utf8');
    const checklist = readFileSync(path.join(repoRoot, 'src', 'factory', 'StoreKeysGuide.tsx'), 'utf8');
    expect(routes.match(/AUTOPILOT_SCOPES = '([^']+)'/)?.[1]).toBe(REQUIRED_SCOPES);
    expect(checklist.match(/SCOPES = '([^']+)'/)?.[1]).toBe(REQUIRED_SCOPES);
  });

  it('progress steps and port name match src/hosted/extensionConnect.ts', () => {
    expect(CONNECT_STEPS.map((s) => ({ id: s.id, label: s.label }))).toEqual(STEPS.map((s) => ({ id: s.id, label: s.label })));
    expect(APP_PORT_NAME).toBe(PORT_NAME);
    // Every name the web app may try (new first, then the old one) is one the extension answers.
    expect([...APP_PORT_NAMES]).toEqual([...PORT_NAMES]);
  });
});

describe('secret hygiene in the extension source', () => {
  const sources = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const abs = path.join(dir, name);
      if (statSync(abs).isDirectory()) { if (!['tests', 'scripts', 'dist', 'node_modules'].includes(name)) walk(abs); }
      else if (abs.endsWith('.js')) sources.push([path.relative(extRoot, abs), readFileSync(abs, 'utf8')]);
    }
  };
  walk(extRoot);

  it('never logs, stores, or sends data over the network', () => {
    expect(sources.length).toBeGreaterThanOrEqual(8);
    for (const [file, text] of sources) {
      expect(text, file).not.toMatch(/console\.(log|info|debug|warn|error)\s*\(/);
      expect(text, file).not.toMatch(/chrome\.storage|localStorage|sessionStorage|indexedDB/);
      expect(text, file).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/);
    }
  });
});

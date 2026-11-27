// The least-privilege rules manifest.json must keep. Used by zip.mjs and the unit tests.
import { createHash } from 'node:crypto';

export const ALLOWED_PERMISSIONS = ['scripting'];
export const HOST_PERMISSIONS = ['https://dev.shopify.com/*', 'https://admin.shopify.com/*'];
export const EXTERNAL_MATCHES = ['https://app.manasites.com/*', 'https://app.getvibeport.com/*', 'http://127.0.0.1:5187/*'];

const sameSet = (a, b) => Array.isArray(a) && a.length === b.length && b.every((x) => a.includes(x));

/** Returns a list of problems (empty = fine). */
export function checkManifest(manifest) {
  const problems = [];
  if (manifest.manifest_version !== 3) problems.push('manifest_version must be 3');
  const perms = manifest.permissions ?? [];
  for (const p of perms) if (!ALLOWED_PERMISSIONS.includes(p)) problems.push(`unexpected permission "${p}"`);
  if (!sameSet(manifest.host_permissions, HOST_PERMISSIONS)) problems.push(`host_permissions must be exactly ${HOST_PERMISSIONS.join(', ')}`);
  if (manifest.optional_permissions?.length || manifest.optional_host_permissions?.length) problems.push('no optional permissions');
  if (manifest.content_scripts?.length) problems.push('no declared content_scripts (the driver is injected on demand)');
  const ext = manifest.externally_connectable ?? {};
  if (!sameSet(ext.matches, EXTERNAL_MATCHES)) problems.push(`externally_connectable.matches must be exactly ${EXTERNAL_MATCHES.join(', ')}`);
  if (ext.ids?.length) problems.push('externally_connectable.ids must be empty (no other extensions)');
  const text = JSON.stringify(manifest);
  if (text.includes('<all_urls>') || /"\*:\/\/\*\/\*"/.test(text)) problems.push('no <all_urls> / *://*/*');
  if (manifest.web_accessible_resources?.length) problems.push('no web_accessible_resources');
  return problems;
}

/** Chrome's extension id for a manifest "key" (base64 SPKI public key). */
export function extensionIdFromKey(base64Key) {
  const hash = createHash('sha256').update(Buffer.from(base64Key, 'base64')).digest('hex').slice(0, 32);
  return [...hash].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

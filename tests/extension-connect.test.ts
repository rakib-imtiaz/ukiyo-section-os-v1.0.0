import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CONNECT_STEPS, DEV_EXTENSION_ID, ExtensionConnectError, PORT_NAME, PORT_NAMES, connectWithExtension, detectExtension,
  getExtensionId, normalizeShopDomain, type ConnectProgress,
} from '../src/hosted/extensionConnect';

const ID = '0123456789abcdef0123456789abcdef';
const SECRET = 'shpss_TestSecret_123';
const SHOP = 'acme-dev.myshopify.com';

type Listener<T> = (value: T) => void;

/** A fake chrome.runtime as a web page sees it, with a scripted extension behind it. */
function fakeRuntime(behave: { installed?: boolean; onConnect?: (port: FakePort) => void; ping?: unknown; pingDelayMs?: number }) {
  const runtime = {
    lastError: undefined as { message: string } | undefined,
    sent: [] as unknown[],
    ports: [] as FakePort[],
    sendMessage(extensionId: string, message: unknown, callback: (response: unknown) => void) {
      runtime.sent.push({ extensionId, message });
      setTimeout(() => {
        if (behave.installed === false) { runtime.lastError = { message: 'Could not establish connection. Receiving end does not exist.' }; callback(undefined); runtime.lastError = undefined; return; }
        callback(behave.ping ?? { ok: true, version: '0.1.0' });
      }, behave.pingDelayMs ?? 0);
    },
    connect(extensionId: string, info: { name: string }) {
      const port = new FakePort(extensionId, info.name, runtime);
      runtime.ports.push(port);
      setTimeout(() => {
        if (behave.installed === false) { runtime.lastError = { message: 'Could not establish connection. Receiving end does not exist.' }; port.fireDisconnect(); runtime.lastError = undefined; return; }
        behave.onConnect?.(port);
      }, 0);
      return port;
    },
  };
  return runtime;
}

class FakePort {
  readonly posted: unknown[] = [];
  disconnected = false;
  private messageListeners: Array<Listener<unknown>> = [];
  private disconnectListeners: Array<() => void> = [];
  private incomingHandler: ((message: unknown) => void) | null = null;
  constructor(readonly extensionId: string, readonly name: string, readonly runtime: { lastError?: unknown }) {}
  onMessage = { addListener: (callback: Listener<unknown>) => { this.messageListeners.push(callback); } };
  onDisconnect = { addListener: (callback: () => void) => { this.disconnectListeners.push(callback); } };
  postMessage(message: unknown) { this.posted.push(message); this.incomingHandler?.(message); }
  disconnect() { this.disconnected = true; }
  /** The extension side. */
  onPageMessage(handler: (message: unknown) => void) { this.incomingHandler = handler; for (const m of this.posted) handler(m); }
  send(message: unknown) { for (const l of this.messageListeners) l(message); }
  fireDisconnect() { for (const l of this.disconnectListeners) l(); }
}

const setChrome = (runtime: unknown) => { (globalThis as { chrome?: unknown }).chrome = runtime ? { runtime } : undefined; };

afterEach(() => { setChrome(undefined); vi.unstubAllEnvs(); vi.useRealTimers(); });

describe('extension id', () => {
  it('uses the dev id unless VITE_MANASITES_EXTENSION_ID holds a valid id', () => {
    expect(DEV_EXTENSION_ID).toMatch(/^[a-p]{32}$/);
    expect(getExtensionId()).toBe(DEV_EXTENSION_ID);
    vi.stubEnv('VITE_MANASITES_EXTENSION_ID', 'abcdefghijklmnopabcdefghijklmnop');
    expect(getExtensionId()).toBe('abcdefghijklmnopabcdefghijklmnop');
    vi.stubEnv('VITE_MANASITES_EXTENSION_ID', 'not-an-id');
    expect(getExtensionId()).toBe(DEV_EXTENSION_ID);
  });
});

describe('normalizeShopDomain', () => {
  it('accepts the usual ways of writing a store', () => {
    expect(normalizeShopDomain('Acme-Dev')).toBe(SHOP);
    expect(normalizeShopDomain('https://acme-dev.myshopify.com/admin')).toBe(SHOP);
    expect(normalizeShopDomain('admin.shopify.com/store/acme-dev/products')).toBe(SHOP);
    expect(normalizeShopDomain('evil.com')).toBeNull();
    expect(normalizeShopDomain('acme.myshopify.com.evil.com')).toBeNull();
  });
});

describe('detectExtension', () => {
  it('not installed when the page has no chrome.runtime', async () => {
    setChrome(undefined);
    await expect(detectExtension()).resolves.toEqual({ installed: false });
  });

  it('installed with version when the extension answers the ping', async () => {
    const runtime = fakeRuntime({});
    setChrome(runtime);
    await expect(detectExtension()).resolves.toEqual({ installed: true, version: '0.1.0' });
    expect(runtime.sent).toEqual([{ extensionId: DEV_EXTENSION_ID, message: { type: 'ping' } }]);
  });

  it('not installed on lastError, a bad answer, or no answer in time', async () => {
    setChrome(fakeRuntime({ installed: false }));
    await expect(detectExtension()).resolves.toEqual({ installed: false });
    setChrome(fakeRuntime({ ping: { ok: false, code: 'FORBIDDEN' } }));
    await expect(detectExtension()).resolves.toEqual({ installed: false });
    setChrome(fakeRuntime({ pingDelayMs: 200 }));
    await expect(detectExtension({ timeoutMs: 20 })).resolves.toEqual({ installed: false });
  });
});

describe('connectWithExtension', () => {
  it('sends connect on the named port, relays progress, resolves with the keys', async () => {
    const runtime = fakeRuntime({
      onConnect: (port) => port.onPageMessage((message) => {
        expect(message).toEqual({ type: 'connect', shop: SHOP });
        port.send({ type: 'progress', step: 'open_dashboard', index: 0, total: 7, label: 'Opening', status: 'active', message: 'Opening…' });
        port.send({ type: 'progress', step: 'open_dashboard', index: 0, total: 7, label: 'Opening', status: 'waiting', message: 'Please sign in' });
        port.send({ type: 'progress', step: 'bogus' });
        port.send({ type: 'result', ok: true, clientId: ID, clientSecret: SECRET, shop: SHOP });
      }),
    });
    setChrome(runtime);
    const seen: ConnectProgress[] = [];
    const result = await connectWithExtension('acme-dev', (p) => seen.push(p));
    expect(result).toEqual({ clientId: ID, clientSecret: SECRET, shop: SHOP });
    expect(seen.map((p) => p.status)).toEqual(['active', 'waiting']);
    expect(runtime.ports[0].name).toBe(PORT_NAME);
    expect(runtime.ports[0].extensionId).toBe(DEV_EXTENSION_ID);
    expect(runtime.ports[0].disconnected).toBe(true);
  });

  // 2026-12-06: the port is "manasites-connect". An extension installed before answers only
  // "vibeport-connect" and closes any other port at once (no message, no error).
  it('opens the new port name first; an old extension gets one more try with the old name', async () => {
    expect(PORT_NAME).toBe('manasites-connect');
    expect(PORT_NAMES).toEqual(['manasites-connect', 'vibeport-connect']);
    const runtime = fakeRuntime({
      onConnect: (port) => {
        if (port.name !== 'vibeport-connect') { port.fireDisconnect(); return; } // what the old extension does
        port.onPageMessage(() => port.send({ type: 'result', ok: true, clientId: ID, clientSecret: SECRET, shop: SHOP }));
      },
    });
    setChrome(runtime);
    await expect(connectWithExtension(SHOP)).resolves.toEqual({ clientId: ID, clientSecret: SECRET, shop: SHOP });
    expect(runtime.ports.map((port) => port.name)).toEqual(['manasites-connect', 'vibeport-connect']);
    expect(runtime.ports[1].posted[0]).toEqual({ type: 'connect', shop: SHOP });
  });

  it('a new extension answers on the new name: one port only', async () => {
    const runtime = fakeRuntime({ onConnect: (port) => port.onPageMessage(() => port.send({ type: 'result', ok: true, clientId: ID, clientSecret: SECRET, shop: SHOP })) });
    setChrome(runtime);
    await connectWithExtension(SHOP);
    expect(runtime.ports.map((port) => port.name)).toEqual(['manasites-connect']);
  });

  it('an extension that closes both names is DISCONNECTED after the second try (no endless retries)', async () => {
    const runtime = fakeRuntime({ onConnect: (port) => port.fireDisconnect() });
    setChrome(runtime);
    await expect(connectWithExtension(SHOP)).rejects.toMatchObject({ code: 'DISCONNECTED' });
    expect(runtime.ports).toHaveLength(2);
  });

  it('passes an app name when given', async () => {
    const runtime = fakeRuntime({ onConnect: (port) => port.onPageMessage(() => port.send({ type: 'result', ok: true, clientId: ID, clientSecret: SECRET, shop: SHOP })) });
    setChrome(runtime);
    await connectWithExtension(SHOP, undefined, { appName: 'Acme bot' });
    expect(runtime.ports[0].posted[0]).toEqual({ type: 'connect', shop: SHOP, appName: 'Acme bot' });
  });

  it.each(['NOT_SIGNED_IN', 'STORE_NOT_IN_ORG', 'NO_PLAN', 'SELECTOR_CHANGED', 'CANCELLED', 'TIMEOUT', 'BUSY'] as const)('rejects with typed error %s', async (code) => {
    setChrome(fakeRuntime({ onConnect: (port) => port.onPageMessage(() => port.send({ type: 'result', ok: false, code, message: `msg ${code}`, step: 'install' })) }));
    const error = await connectWithExtension(SHOP).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ExtensionConnectError);
    expect(error).toMatchObject({ code, message: `msg ${code}`, step: 'install' });
  });

  it('maps unknown codes to INTERNAL', async () => {
    setChrome(fakeRuntime({ onConnect: (port) => port.onPageMessage(() => port.send({ type: 'result', ok: false, code: 'WHAT', message: 'x' })) }));
    await expect(connectWithExtension(SHOP)).rejects.toMatchObject({ code: 'INTERNAL' });
  });

  it('rejects keys in the wrong shape or for another store', async () => {
    setChrome(fakeRuntime({ onConnect: (port) => port.onPageMessage(() => port.send({ type: 'result', ok: true, clientId: 'short', clientSecret: SECRET, shop: SHOP })) }));
    await expect(connectWithExtension(SHOP)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    setChrome(fakeRuntime({ onConnect: (port) => port.onPageMessage(() => port.send({ type: 'result', ok: true, clientId: ID, clientSecret: SECRET, shop: 'other.myshopify.com' })) }));
    await expect(connectWithExtension(SHOP)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
  });

  it('NOT_INSTALLED when the port drops with lastError, DISCONNECTED when it drops mid-run', async () => {
    setChrome(fakeRuntime({ installed: false }));
    await expect(connectWithExtension(SHOP)).rejects.toMatchObject({ code: 'NOT_INSTALLED' });
    setChrome(fakeRuntime({ onConnect: (port) => port.onPageMessage(() => { port.send({ type: 'progress', step: 'create_app', status: 'active', message: 'x' }); port.fireDisconnect(); }) }));
    await expect(connectWithExtension(SHOP)).rejects.toMatchObject({ code: 'DISCONNECTED' });
  });

  it('NOT_INSTALLED / NOT_SUPPORTED without chrome.runtime, BAD_REQUEST on a bad store', async () => {
    setChrome(undefined);
    const error = await connectWithExtension(SHOP).catch((e: unknown) => e) as ExtensionConnectError;
    expect(['NOT_INSTALLED', 'NOT_SUPPORTED']).toContain(error.code);
    setChrome(fakeRuntime({}));
    await expect(connectWithExtension('evil.com')).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('abort sends cancel to the extension and rejects with CANCELLED', async () => {
    const runtime = fakeRuntime({ onConnect: (port) => port.onPageMessage((message) => { if ((message as { type?: string }).type === 'connect') port.send({ type: 'progress', step: 'open_dashboard', status: 'active', message: 'x' }); }) });
    setChrome(runtime);
    const controller = new AbortController();
    const pending = connectWithExtension(SHOP, () => controller.abort(), { signal: controller.signal });
    await expect(pending).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(runtime.ports[0].posted).toContainEqual({ type: 'cancel' });
    expect(runtime.ports[0].disconnected).toBe(true);
  });

  it('times out if the extension never answers', async () => {
    setChrome(fakeRuntime({ onConnect: () => {} }));
    await expect(connectWithExtension(SHOP, undefined, { timeoutMs: 30 })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  it('exposes the step list for the UI', () => {
    expect(CONNECT_STEPS.map((s) => s.id)).toEqual(['open_dashboard', 'create_app', 'set_permissions', 'release', 'install', 'read_keys', 'done']);
  });
});

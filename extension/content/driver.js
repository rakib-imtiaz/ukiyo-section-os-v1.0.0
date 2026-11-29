// Manasites Connect — page driver. Injected by the service worker into dev.shopify.com and
// admin.shopify.com tabs it opened itself (chrome.scripting, isolated world; the page's own scripts
// can't see it). It finds, fills, clicks and reads; it never navigates by itself and never sends
// anything anywhere: results go back to the service worker only.
//
// Every selector and text pattern arrives as the `S` argument (extension/lib/selectors.js), so a
// Shopify UI change is fixed in that one file. Searches pierce shadow roots, open and closed
// (chrome.dom.openOrClosedShadowRoot), the way Playwright locators do.
(() => {
  if (globalThis.__manasitesDriver) return;

  const toRe = (p) => (p instanceof RegExp ? p : new RegExp(p.re, p.flags));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const norm = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

  const shadowOf = (el) => {
    try {
      if (el.shadowRoot) return el.shadowRoot;
      const dom = globalThis.chrome && globalThis.chrome.dom;
      return dom && typeof dom.openOrClosedShadowRoot === 'function' ? dom.openOrClosedShadowRoot(el) : null;
    } catch { return null; }
  };

  /** Every root (the start node and all nested shadow roots) under `start`. */
  const rootsUnder = (start) => {
    const out = [];
    const visit = (root) => {
      out.push(root);
      for (const el of root.querySelectorAll('*')) { const sr = shadowOf(el); if (sr) visit(sr); }
    };
    visit(start);
    if (start.nodeType === 1) { const own = shadowOf(start); if (own) visit(own); }
    return out;
  };

  const deepAll = (selector, start = document) => {
    const found = [];
    for (const root of rootsUnder(start)) for (const el of root.querySelectorAll(selector)) found.push(el);
    return found;
  };

  /** Parent across shadow boundaries. */
  const parentOf = (el) => el.parentElement || (el.parentNode && el.parentNode.host) || null;

  const visible = (el) => {
    if (!el || !el.isConnected) return false;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    if (style.display === 'contents') {
      const kids = [...el.children, ...((shadowOf(el) && shadowOf(el).children) || [])];
      return kids.some(visible);
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  /** Readable text of an element, including its shadow content (styles/scripts skipped). */
  const textOf = (el) => {
    const light = norm(el.innerText ?? el.textContent);
    if (light) return light;
    const sr = shadowOf(el);
    if (!sr) return '';
    return norm([...sr.children].filter((c) => !/^(STYLE|SCRIPT|TEMPLATE)$/.test(c.tagName)).map((c) => c.innerText ?? c.textContent).join(' '));
  };

  const nameOf = (el) => norm(el.getAttribute('aria-label') || textOf(el) || el.value || el.getAttribute('title') || '');

  /** All page text, shadow roots included. */
  const pageText = () => rootsUnder(document).map((root) => (root === document ? (document.body ? document.body.innerText : '') : [...root.children].filter((c) => !/^(STYLE|SCRIPT|TEMPLATE)$/.test(c.tagName)).map((c) => c.innerText ?? c.textContent ?? '').join(' '))).join('\n');

  const isDisabled = (el) => {
    if (el.disabled === true || el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return true;
    const sr = shadowOf(el);
    const inner = sr && sr.querySelector('button, [role="button"]');
    return Boolean(inner && (inner.disabled || inner.getAttribute('aria-disabled') === 'true'));
  };

  const clickables = (S, re, within = document) =>
    deepAll(S.clickable, within).filter((el) => visible(el) && re.test(nameOf(el)));

  const click = (el) => {
    const sr = shadowOf(el);
    const inner = sr && sr.querySelector('button, [role="button"], a[href]');
    (inner || el).click();
  };

  const dialogs = (S) => deepAll(S.dialog).filter(visible);
  const insideDialog = (el, S) => {
    for (let node = el; node; node = parentOf(node)) if (node.matches && node.matches(S.dialog)) return true;
    return false;
  };

  /** Set a field's value the way typing would, so React/Polaris state sees it. */
  const setValue = (el, value) => {
    el.focus();
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  };

  /** Playwright-style getByLabel: <label>, aria-label, aria-labelledby, or a web component's label="". */
  const findField = (S, re) => {
    const fieldIn = (host) => deepAll(S.field, host).find(visible) || null;
    for (const label of deepAll(S.label)) {
      if (!re.test(textOf(label))) continue;
      const root = label.getRootNode();
      const control = label.control
        || (label.htmlFor && root.getElementById && root.getElementById(label.htmlFor))
        || label.querySelector(S.field);
      if (control && visible(control)) return control;
    }
    for (const el of deepAll(S.field)) {
      if (!visible(el)) continue;
      if (re.test(el.getAttribute('aria-label') || '')) return el;
      const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
      const root = el.getRootNode();
      if (ids.some((id) => { const node = root.getElementById && root.getElementById(id); return node && re.test(textOf(node)); })) return el;
    }
    for (const host of deepAll('[label]')) {
      if (re.test(host.getAttribute('label') || '')) { const inner = fieldIn(host); if (inner) return inner; }
    }
    return null;
  };

  /** Repeat fn until it returns something (not null/undefined) or time is up. */
  const poll = async (timeoutMs, fn, fallback) => {
    const until = Date.now() + Math.max(0, timeoutMs || 0);
    for (;;) {
      const value = fn();
      if (value !== null && value !== undefined) return value;
      if (Date.now() >= until) return fallback;
      await sleep(250);
    }
  };

  const inputValues = () => deepAll('input, textarea').map((el) => String(el.value || ''));
  const pickKeys = (S, values) => {
    const idRe = toRe(S.clientIdValue);
    const secretRe = toRe(S.clientSecretValue);
    const list = values.map((v) => v.trim());
    return { clientId: list.find((v) => idRe.test(v)) || null, clientSecret: list.find((v) => secretRe.test(v)) || null };
  };

  /** The row an install link sits in: the largest ancestor that still holds only this one link. */
  const rowOf = (link, S) => {
    let row = link;
    for (let node = parentOf(link); node && node !== document.body; node = parentOf(node)) {
      if (deepAll(S.installStoreLink, node).length > 1) break;
      row = node;
    }
    return row;
  };

  const OPS = {
    async probe() {
      return { url: location.href, readyState: document.readyState };
    },

    /** Store admin → Settings → Apps → Develop apps links to the owning org's Dev Dashboard. */
    async orgFromStoreAdmin({ timeoutMs }, S) {
      const orgRe = toRe(S.orgFromHref);
      const noAccess = toRe(S.noStoreAccessText);
      return poll(timeoutMs, () => {
        if (noAccess.test(pageText())) return { state: 'no-access' };
        for (const a of deepAll(S.orgLink)) {
          const match = orgRe.exec(a.href || a.getAttribute('href') || '');
          if (match) return { state: 'ok', orgId: match[1] };
        }
        return null;
      }, { state: 'unknown' });
    },

    /** Find an app on the apps list whose name is exactly `name`. Waits for the list to settle so a
     *  late-rendering row can't cause a duplicate app. */
    async findApp({ name, timeoutMs }, S) {
      const want = norm(name).toLowerCase();
      const appRe = toRe(S.appUrl);
      const readyRe = toRe(S.appsListReadyText);
      let readySince = 0;
      return poll(timeoutMs, () => {
        const links = deepAll(S.appLink).filter((a) => appRe.test(a.getAttribute('href') || ''));
        for (const a of links) {
          const texts = [a, ...a.querySelectorAll('*')].map((el) => norm(el.textContent).toLowerCase());
          if (texts.includes(want) || norm(a.getAttribute('aria-label')).toLowerCase() === want) {
            return { ready: true, appId: appRe.exec(a.getAttribute('href'))[1] };
          }
        }
        const ready = links.length > 0 || clickables(S, readyRe).length > 0;
        if (!ready) { readySince = 0; return null; }
        readySince = readySince || Date.now();
        return Date.now() - readySince >= 1500 ? { ready: true, appId: null } : null;
      }, { ready: false, appId: null });
    },

    /** "Start from Dev Dashboard": fill App name (+ Scopes when the form has it), press Create. */
    async createApp({ name, scopes, timeoutMs }, S) {
      const nameBox = await poll(timeoutMs, () => findField(S, toRe(S.appNameLabel)) || null, null)
        || deepAll(S.appNameFallback).filter(visible).pop() || null;
      if (!nameBox) return { ok: false, missing: 'name' };
      setValue(nameBox, String(name).slice(0, S.appNameMaxLength));
      let filledScopes = false;
      const scopesBox = findField(S, toRe(S.createScopesLabel));
      if (scopesBox && scopes) { setValue(scopesBox, scopes); filledScopes = true; }
      const button = await poll(Math.min(timeoutMs, 5000), () => {
        const list = clickables(S, toRe(S.createButtonText)).filter((b) => !isDisabled(b));
        return list.length ? list[list.length - 1] : null;
      }, null) || deepAll(S.createButtonFallback).filter((b) => visible(b) && !isDisabled(b)).pop() || null;
      if (!button) return { ok: false, missing: 'button', filledScopes };
      click(button);
      return { ok: true, filledScopes };
    },

    /** Sept 2026: "Create app" opens a "Release version" dialog — press its Release. */
    async confirmFirstRelease(_args, S) {
      const textRe = toRe(S.firstReleaseDialogText);
      const releaseRe = toRe(S.releaseButtonText);
      for (const dialog of dialogs(S)) {
        if (!textRe.test(textOf(dialog))) continue;
        const button = clickables(S, releaseRe, dialog).filter((b) => !isDisabled(b)).pop();
        if (button) { click(button); return { clicked: true }; }
        return { clicked: false, dialog: true };
      }
      return { clicked: false };
    },

    /** Version editor: fill the FIRST scopes textarea (required scopes; the second is optional). */
    async fillScopes({ scopes, timeoutMs }, S) {
      const area = await poll(timeoutMs, () => deepAll(S.scopesTextarea).filter(visible)[0] || null, null);
      if (!area) return { ok: false };
      setValue(area, scopes);
      return { ok: true, textareas: deepAll(S.scopesTextarea).filter(visible).length };
    },

    /** Header "Release" → "Release this new version?" dialog → its Release. */
    async release({ timeoutMs }, S) {
      const releaseRe = toRe(S.releaseButtonText);
      const headerButtons = () => clickables(S, releaseRe).filter((b) => !insideDialog(b, S));
      const header = await poll(timeoutMs, () => headerButtons().find((b) => !isDisabled(b)) || null, null);
      if (!header) return { opened: false, confirmed: false, disabled: headerButtons().length > 0 };
      click(header);
      const confirm = await poll(Math.min(timeoutMs, 8000), () => {
        for (const dialog of dialogs(S)) {
          const button = clickables(S, releaseRe, dialog).filter((b) => !isDisabled(b)).pop()
            || deepAll(S.releaseConfirmFallback, dialog).filter((b) => visible(b) && !isDisabled(b)).pop();
          if (button) return button;
        }
        return null;
      }, null);
      if (!confirm) return { opened: true, confirmed: false };
      click(confirm);
      return { opened: true, confirmed: true };
    },

    async releaseState(_args, S) {
      const releaseRe = toRe(S.releaseButtonText);
      return { dialogOpen: dialogs(S).some((d) => clickables(S, releaseRe, d).length > 0) };
    },

    /** A visible, short error message (alerts / critical banners), or null. */
    async pageError(_args, S) {
      for (const el of deepAll(S.pageError)) {
        if (!visible(el)) continue;
        const text = textOf(el);
        if (text.length >= 3 && text.length <= 400) return { text };
      }
      return { text: null };
    },

    /** Settings tab: classify every input value by shape; optionally press "Reveal client secret". */
    async readKeys({ reveal, timeoutMs }, S) {
      let keys = await poll(timeoutMs, () => { const k = pickKeys(S, inputValues()); return k.clientId ? k : null; }, null);
      if (!keys) {
        const idMatch = pageText().match(toRe(S.clientIdInText));
        keys = { clientId: idMatch ? idMatch[0] : null, clientSecret: null };
      }
      let revealFound = false;
      if (reveal && !keys.clientSecret) {
        const textRe = toRe(S.revealSecretText);
        let button = deepAll(S.revealSecretButton).find(visible) || null;
        if (!button) {
          // Fallback: a "Reveal"/"Show" control next to the password-type secret field.
          for (const field of deepAll('input[type="password"]')) {
            for (let node = parentOf(field), depth = 0; node && depth < 5 && !button; node = parentOf(node), depth += 1) {
              button = clickables(S, textRe, node)[0] || null;
            }
            if (button) break;
          }
        }
        if (button) {
          revealFound = true;
          click(button);
          const secretRe = toRe(S.clientSecretInText);
          keys.clientSecret = await poll(5000, () => pickKeys(S, inputValues()).clientSecret || (pageText().match(secretRe) || [])[0] || null, null);
        }
      }
      return { clientId: keys.clientId || null, clientSecret: keys.clientSecret || null, revealFound };
    },

    /** Install picker: the org's stores as oauth links; match by the real myshopify handle. */
    async installPicker({ shop, timeoutMs }, S) {
      const handle = String(shop).replace(/\.myshopify\.com$/i, '').toLowerCase();
      const escaped = handle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const domainRe = new RegExp(`(^|[^a-z0-9-])${escaped}\\.myshopify\\.com\\b`, 'i');
      const hrefRe = new RegExp(`/store/${escaped}(?:[/?#]|$)`, 'i');
      const crossOrg = toRe(S.crossOrgText);
      let seenSince = 0;
      return poll(timeoutMs, () => {
        if (crossOrg.test(pageText())) return { crossOrg: true, href: null, storeCount: 0 };
        const links = deepAll(S.installStoreLink);
        if (!links.length) return null;
        for (const link of links) {
          const href = link.href || '';
          let path = '';
          try { path = new URL(href).pathname; } catch { /* relative or broken: skip the href test */ }
          if (hrefRe.test(path) || domainRe.test(textOf(link)) || domainRe.test(textOf(rowOf(link, S)))) {
            return { crossOrg: false, href, storeCount: links.length };
          }
        }
        // The list may still be filling in: give it a moment before calling the store missing.
        seenSince = seenSince || Date.now();
        return Date.now() - seenSince >= 1500 ? { crossOrg: false, href: null, storeCount: links.length } : null;
      }, { crossOrg: false, href: null, storeCount: 0 });
    },

    /** The store's install screen: cross-org banner, disabled Install (no plan), or Install.
     *  States: cross-org | no-plan (disabled for stableMs) | clicked | ready | disabled (at timeout,
     *  e.g. busy installing) | none (no Install button at all). */
    async installPage({ click: shouldClick, timeoutMs, stableMs }, S) {
      const crossOrg = toRe(S.crossOrgText);
      const installRe = toRe(S.installButtonText);
      const until = Date.now() + Math.max(0, timeoutMs || 0);
      let disabledSince = 0;
      for (;;) {
        if (crossOrg.test(pageText())) return { state: 'cross-org' };
        const button = clickables(S, installRe)[0] || null;
        if (button) {
          if (isDisabled(button)) {
            disabledSince = disabledSince || Date.now();
            if (Date.now() - disabledSince >= (stableMs || 0)) return { state: 'no-plan' };
          } else {
            disabledSince = 0;
            if (shouldClick) { click(button); return { state: 'clicked' }; }
            return { state: 'ready' };
          }
        }
        if (Date.now() >= until) return { state: button ? 'disabled' : 'none' };
        await sleep(250);
      }
    },
  };

  globalThis.__manasitesDriver = {
    async run(op, args, S) {
      const fn = Object.prototype.hasOwnProperty.call(OPS, op) ? OPS[op] : null;
      if (!fn) return { __error: 'unknown-op' };
      try { return await fn(args || {}, S); }
      catch (error) { return { __error: 'op-failed', message: String((error && error.message) || error).slice(0, 200) }; }
    },
  };
})();

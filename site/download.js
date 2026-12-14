// Download page: fills the two installer buttons from the Manasites Cloud (GET /v1/downloads) and marks
// the one for the visitor's computer. The Cloud only gives out links; the app itself needs a signed-in
// account with a seat before it does anything.
(() => {
  const root = document.documentElement;
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
  // Local preview: the local Cloud, or ?api=<url> (a stub). The override works on this computer only.
  const override = local ? new URLSearchParams(location.search).get('api') : null;
  const apiUrl = (override || (local ? 'http://127.0.0.1:8800' : root.dataset.apiUrl || '')).replace(/\/+$/, '');
  const $ = (sel, el = document) => el.querySelector(sel);
  // No Intel Mac card since 2026-12-15 (owner: "hide the intel card"; Intel Macs are no longer built).
  const PLATFORMS = ['windows', 'macArm'];
  const option = (platform) => $(`[data-dl="${platform}"]`);
  const status = $('[data-status]');
  const retry = $('[data-retry]');

  // ---------- Which computer is this? ----------
  // Windows and Mac are easy to tell apart. Apple Silicon vs Intel is only known for sure from Chromium's
  // userAgentData (architecture "arm" / "x86"); Safari and Firefox on a Mac report "Intel" either way.
  async function detect() {
    const data = navigator.userAgentData;
    const ua = navigator.userAgent || '';
    const platform = (data?.platform || navigator.platform || '').toLowerCase();
    if (/android|iphone|ipad|ipod/i.test(ua) || data?.mobile) return { os: 'phone' };
    if (platform.startsWith('win') || /windows/i.test(ua)) return { os: 'windows' };
    if (platform.startsWith('mac') || /macintosh|mac os x/i.test(ua)) {
      if (navigator.maxTouchPoints > 1) return { os: 'phone' }; // an iPad that asks for the desktop site
      let arch = null;
      try { arch = (await data?.getHighEntropyValues?.(['architecture']))?.architecture || null; } catch { arch = null; }
      return { os: 'mac', arch: arch === 'arm' ? 'macArm' : arch === 'x86' ? 'macIntel' : null };
    }
    return { os: 'other' };
  }

  function mark(platforms) {
    for (const platform of PLATFORMS) {
      const el = option(platform);
      const on = platforms.includes(platform);
      el.classList.toggle('is-pick', on);
      $('[data-pick]', el).hidden = !on;
    }
  }

  // ---------- The links ----------
  function fill(answer) {
    let any = false;
    for (const platform of PLATFORMS) {
      const el = option(platform);
      const entry = answer?.[platform] || {};
      const url = typeof entry.url === 'string' && /^https?:\/\//.test(entry.url) ? entry.url : null;
      const version = typeof entry.version === 'string' ? entry.version : null;
      if (url) {
        any = true;
        el.href = url;
        el.removeAttribute('aria-disabled');
        el.classList.remove('is-off');
        $('[data-ver]', el).textContent = version ? `Version ${version}` : 'Latest version';
        $('[data-go]', el).textContent = 'Download';
      } else {
        el.removeAttribute('href');
        el.setAttribute('aria-disabled', 'true');
        el.classList.add('is-off');
        $('[data-ver]', el).textContent = '';
        $('[data-go]', el).textContent = 'Not available yet';
      }
    }
    status.textContent = any ? '' : 'The installers are not available yet. Check back soon.';
    status.parentElement.classList.toggle('is-empty', any);
    retry.hidden = true;
  }

  function failed() {
    for (const platform of PLATFORMS) {
      const el = option(platform);
      el.classList.add('is-off');
      el.setAttribute('aria-disabled', 'true');
      el.removeAttribute('href');
      $('[data-ver]', el).textContent = '';
      $('[data-go]', el).textContent = 'Loading…';
    }
    status.textContent = 'Downloads are loading slowly. Try again in a minute.';
    status.parentElement.classList.remove('is-empty');
    retry.hidden = false;
  }

  async function load() {
    retry.hidden = true;
    status.textContent = 'Loading the download links…';
    if (!apiUrl) return failed();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`${apiUrl}/v1/downloads`, { headers: { Accept: 'application/json' }, signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      fill(await response.json());
    } catch {
      failed();
    } finally {
      clearTimeout(timer);
    }
  }

  // A disabled option is an <a> without href: keep it from doing anything on click or Enter.
  for (const platform of PLATFORMS) option(platform).addEventListener('click', (event) => { if (!event.currentTarget.href) event.preventDefault(); });
  retry.addEventListener('click', load);

  detect().then(({ os, arch }) => {
    root.dataset.os = os;
    if (os === 'windows') mark(['windows']);
    // A Mac: the Apple Silicon card, unless the browser says for sure it is an Intel Mac (Chromium only).
    else if (os === 'mac') mark(arch === 'macIntel' ? [] : ['macArm']);
    else mark([]);
    const help = $('[data-mac-help]');
    if (os === 'phone') help.textContent = 'On a phone or tablet? Open this page on your Windows PC or Mac to download the app.';
    else if (os === 'other') help.textContent = 'The desktop app runs on Windows, and on Macs with Apple Silicon (M1 and newer).';
    else if (os === 'mac' && arch === 'macArm') help.hidden = true;
    else if (os === 'mac' && arch === 'macIntel') help.textContent = 'This Mac has an Intel chip. The Mac app needs Apple Silicon (M1 and newer), so it does not run on this Mac.';
  });
  load();
})();

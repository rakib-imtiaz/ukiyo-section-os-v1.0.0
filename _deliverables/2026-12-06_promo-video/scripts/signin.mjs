// Sign the capture browser in to the local demo (http://127.0.0.1:5187) with an email code.
// The code is read from our own demo log (DEMO_LOG), never from .hosted-dev/.
import { readFileSync } from 'node:fs';
import { sleep } from './cdp.mjs';

export const APP = 'http://127.0.0.1:5187';
const LOG = process.env.DEMO_LOG || 'C:/Users/USER/.claude/jobs/56a32334/tmp/hosted-dev.log';

function latestCode(email, after) {
  const lines = readFileSync(LOG, 'utf8').split(/\r?\n/).slice(after);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (line.toLowerCase().includes(email.toLowerCase()) && /code/i.test(line)) {
      const m = line.match(/\b(\d{6})\b/);
      if (m) return m[1];
    }
  }
  return null;
}

export async function signIn(page, email) {
  await page.goto(`${APP}/`, { settle: 1200 });
  const before = readFileSync(LOG, 'utf8').split(/\r?\n/).length - 1;
  const started = await page.js(`fetch('/api/hosted/auth/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ email: ${JSON.stringify(email)} }) }).then(r => r.status)`);
  if (started >= 400) throw new Error(`auth/start answered ${started}`);
  let code = null;
  for (let i = 0; i < 60 && !code; i += 1) { await sleep(250); code = latestCode(email, before); }
  if (!code) throw new Error('No sign-in code found in the demo log');
  const verified = await page.js(`fetch('/api/hosted/auth/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ email: ${JSON.stringify(email)}, code: ${JSON.stringify(code)}, remember: true }) }).then(r => r.status)`);
  if (verified >= 400) throw new Error(`auth/verify answered ${verified}`);
  return true;
}

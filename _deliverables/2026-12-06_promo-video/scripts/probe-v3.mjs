// v3 helper: sign in to the LOCAL demo and list the account's builds (read only).
import { launch } from './cdp.mjs';
import { signIn, APP } from './signin.mjs';
const email = process.argv[2] || 'owner@themebot.test';
const { page, close } = await launch({ port: 9383 });
try {
  await page.viewport(1440, 900, 1);
  await signIn(page, email);
  await page.goto(`${APP}/#builds`, { settle: 1500 });
  const jobs = await page.js(`fetch('/api/factory/jobs', { credentials: 'include' }).then(r => r.json()).then(d => (d.jobs || []).map(j => [j.id, j.name, j.status, j.last_score, j.delivery, j.iteration].join(' | ')))`);
  console.log(jobs.join('\n'));
} finally { await close(); }

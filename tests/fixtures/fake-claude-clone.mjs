#!/usr/bin/env node
// TEST FIXTURE — a stand-in for the local build session (`claude -p /clone-theme …` and
// `claude -p <note> --resume <id> …`), used by tests/build-resume.test.ts. It never calls any AI.
// The runner launches it like the real CLI (MANASITES_FAKE_CLAUDE=1 + FACTORY_CLAUDE_PATH=<this file>).
//   fresh run:  prints an init line with a new session id, keeps a transcript like Claude Code does
//               ($CLAUDE_CONFIG_DIR/projects/<slug>/<id>.jsonl — only when CLAUDE_CONFIG_DIR is set),
//               then hangs (CLAUDE_FAKE_HANG_FRESH=1, to be interrupted) or writes qa/reports/final.md.
//   --resume:   fails like Claude Code when CLAUDE_FAKE_RESUME_FAIL=1 (no init line, exit 1), else
//               carries on under that session id and writes qa/reports/final.md.
// Every run appends { argv, sessionId, resumed } to $CLAUDE_FAKE_LOG.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const args = process.argv.slice(2);
const cwd = process.cwd();
const env = process.env;
const out = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
const resumeAt = args.indexOf('--resume');
const resumed = resumeAt >= 0 ? args[resumeAt + 1] : null;
const log = (entry) => { if (env.CLAUDE_FAKE_LOG) appendFileSync(env.CLAUDE_FAKE_LOG, `${JSON.stringify({ at: Date.now(), argv: args, ...entry })}\n`); };

if (resumed && env.CLAUDE_FAKE_RESUME_FAIL === '1') {
  log({ resumed, failed: true });
  process.stderr.write(`No conversation found with session ID: ${resumed}\n`);
  process.exit(1);
}

const sessionId = resumed ?? randomUUID();
log({ sessionId, resumed });
out({ type: 'system', subtype: 'init', cwd, session_id: sessionId, model: 'fake', tools: [] });
if (env.CLAUDE_CONFIG_DIR && !resumed) {
  const folder = path.join(env.CLAUDE_CONFIG_DIR, 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'));
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, `${sessionId}.jsonl`), `${JSON.stringify({ type: 'user', sessionId })}\n`);
}
out({ type: 'assistant', session_id: sessionId, message: { id: `msg_${sessionId.slice(0, 8)}`, model: 'fake', content: [{ type: 'text', text: resumed ? 'Carrying on.' : 'Starting the build.' }], usage: { input_tokens: 1, output_tokens: 1 } } });

if (!resumed && env.CLAUDE_FAKE_HANG_FRESH === '1') {
  // Interrupted from outside (the test stops the build); never finishes on its own.
  setInterval(() => {}, 60_000);
} else {
  mkdirSync(path.join(cwd, 'qa', 'reports'), { recursive: true });
  writeFileSync(path.join(cwd, 'qa', 'reports', 'final.md'), `# Final report\n\nStatus: complete (${resumed ? 'resumed' : 'fresh'} session)\n`);
  out({ type: 'result', subtype: 'success', is_error: false, result: 'done', session_id: sessionId, num_turns: 1, duration_ms: 10 });
  setTimeout(() => process.exit(0), 50);
}

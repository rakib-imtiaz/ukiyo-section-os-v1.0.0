#!/usr/bin/env node
// TEST FIXTURE — a stand-in for the Claude Code CLI in a desktop build chat run (tests/build-chat.test.ts).
// It never calls any AI. The runner launches it (MANASITES_FAKE_CLAUDE=1 + FACTORY_CLAUDE_PATH=<this
// file>) like `claude -p --model sonnet --max-turns N … --settings {permissions}`, with the chat
// prompt on stdin. A plan prompt gets a JSON plan for the file the owner pointed at; an apply prompt
// adds one comment line to each planned file. It prints stream-json (init, one reply, result with a
// cost) and logs its arguments to CLAUDE_FAKE_LOG, so the test can check the permission list.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const prompt = Buffer.concat(chunks).toString('utf8');
const out = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
if (process.env.CLAUDE_FAKE_LOG) appendFileSync(process.env.CLAUDE_FAKE_LOG, `${JSON.stringify({ argv: args, plan: prompt.includes('only PLANS') })}\n`);

const session = 'fake-chat-session';
const usage = { input_tokens: 1200, output_tokens: 150, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
out({ type: 'system', subtype: 'init', session_id: session, model: 'claude-sonnet-4-5' });
let text;
if (prompt.includes('only PLANS')) {
  const file = /file ((?:sections|snippets|assets|templates)\/[\w-]+\.[a-z]+)/.exec(prompt)?.[1] ?? 'sections/hero.liquid';
  const plan = { summary: 'Make the heading bigger.', steps: ['The heading gets bigger.'], files: [{ path: file, action: 'change', why: 'The part you pointed at.' }], question: null };
  text = `Here is the plan.\n\n\`\`\`json\n${JSON.stringify(plan)}\n\`\`\``;
} else {
  const files = [...prompt.matchAll(/^- ((?:sections|snippets|assets|templates)\/[\w.-]+) \((?:change|create)\)/gm)].map((match) => match[1]);
  for (const file of files) {
    const target = path.join(process.cwd(), file);
    writeFileSync(target, `${readFileSync(target, 'utf8')}\n{%- comment -%} Build chat (fake Claude Code) {%- endcomment -%}\n`);
  }
  text = 'Done. The heading is bigger now.';
}
out({ type: 'assistant', message: { id: 'msg_fake_chat', model: 'claude-sonnet-4-5', content: [{ type: 'text', text }], usage } });
out({ type: 'result', subtype: 'success', is_error: false, result: text, session_id: session, num_turns: 1, duration_ms: 50, total_cost_usd: 0.0123,
  usage, modelUsage: { 'claude-sonnet-4-5': { inputTokens: 1200, outputTokens: 150, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0.0123 } } });
process.exit(0);

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createAppLog } from '../desktop/app-log';

let dir: string;
beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'app-log-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });
const read = (d = dir) => readFileSync(path.join(d, 'app.log'), 'utf8');

describe('app log', () => {
  it('writes a line with time and kind, and makes the folder', () => {
    const sub = path.join(dir, 'new', 'logs');
    createAppLog(sub).write('console-error', 'boom');
    expect(read(sub)).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z \[console-error\] boom\n$/);
  });

  it('scrubs secrets', () => {
    const log = createAppLog(dir);
    log.write('t', 'a sk-ant-api03-AbC_123-x b shpat_abc123 c shpss_def456 d shpca_789xyz e');
    log.write('t', 'Authorization: Bearer abc.DEF-123 password=hunter2&x=1 {"password":"s3 cret"}');
    const out = read();
    for (const s of ['sk-ant-api03', 'shpat_abc', 'shpss_def', 'shpca_789', 'abc.DEF-123', 'hunter2', 's3 cret']) expect(out).not.toContain(s);
    expect(out).toContain('Bearer [redacted]');
    expect(out).toContain('"password":"[redacted]"');
    expect(out).toContain('x=1');
  });

  it('cuts long entries', () => {
    createAppLog(dir, { maxEntryChars: 50 }).write('t', 'x'.repeat(5000));
    expect(read().length).toBeLessThan(150);
    createAppLog(dir).write('big', 'y'.repeat(10000));
    expect(read().split('\n')[1].length).toBeLessThan(4100);
  });

  it('rotates to app.log.1 past the size limit', () => {
    const log = createAppLog(dir, { maxBytes: 200 });
    writeFileSync(path.join(dir, 'app.log.1'), 'old');
    for (let i = 0; i < 10; i++) log.write('t', `line ${i} ${'z'.repeat(40)}`);
    expect(existsSync(path.join(dir, 'app.log.1'))).toBe(true);
    expect(readFileSync(path.join(dir, 'app.log.1'), 'utf8')).not.toBe('old');
    expect(read()).toContain('line 9');
  });

  it('never throws on a bad folder', () => {
    const file = path.join(dir, 'a-file');
    writeFileSync(file, 'x');
    expect(() => createAppLog(path.join(file, 'logs')).write('t', 'x')).not.toThrow();
    expect(() => createAppLog('\0bad').write('t', 'x')).not.toThrow();
  });
});

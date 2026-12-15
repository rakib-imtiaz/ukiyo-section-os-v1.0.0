// Writes errors from the app window and crashes to <logs>/app.log.
// No top-level electron import, so tests can load this file.
import { appendFileSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';

export interface AppLogOptions {
  /** Rotate when app.log is bigger than this many bytes. Default 2 MB. */
  maxBytes?: number;
  /** Cut one entry to this many characters. Default 4000. */
  maxEntryChars?: number;
}

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/sk-ant-[A-Za-z0-9_-]+/g, '[redacted]'],
  [/shp(?:at|ss|ca)_[A-Za-z0-9]+/g, '[redacted]'],
  [/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[redacted]'],
  // "password":"value" (JSON) and password=value (query or log text)
  [/("password"\s*:\s*")(?:[^"\\]|\\.)*(")/gi, '$1[redacted]$2'],
  [/(password\s*=\s*)[^\s&;,"']+/gi, '$1[redacted]'],
];

export function scrubSecrets(text: string): string {
  let out = text;
  for (const [pattern, replacement] of SECRET_PATTERNS) out = out.replace(pattern, replacement);
  return out;
}

export function createAppLog(dir: string, options: AppLogOptions = {}) {
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  const maxEntryChars = options.maxEntryChars ?? 4000;
  const file = path.join(dir, 'app.log');

  function write(kind: string, message: string): void {
    try {
      let text = scrubSecrets(String(message));
      if (text.length > maxEntryChars) text = `${text.slice(0, maxEntryChars)}… [cut]`;
      const line = `${new Date().toISOString()} [${scrubSecrets(String(kind))}] ${text}\n`;
      mkdirSync(dir, { recursive: true });
      try {
        if (statSync(file).size > maxBytes) {
          rmSync(`${file}.1`, { force: true });
          renameSync(file, `${file}.1`);
        }
      } catch { /* no file yet */ }
      appendFileSync(file, line);
    } catch { /* logging must never break the app */ }
  }

  return { write, file };
}

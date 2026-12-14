// "What's new" for the in-app update window (2026-12-13, owner: the app should stop and ask before
// it updates). The notes come from the update feed (latest.yml `releaseNotes`, written by
// scripts/desktop/pack.mjs from desktop/release-notes.md). No Electron import: tests load this file.

/** At most 3 short lines from a release's notes: plain text, no HTML, no bullet marks, no headings. */
export function notesOf(raw: unknown, max = 3): string[] {
  const text = Array.isArray(raw)
    ? raw.map((entry) => (entry && typeof entry === 'object' && 'note' in entry ? String((entry as { note: unknown }).note ?? '') : '')).join('\n')
    : typeof raw === 'string' ? raw : '';
  return text
    .replace(/<br\s*\/?>|<\/(p|li|h\d)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^#/.test(line))
    .map((line) => line.replace(/^[-*•]\s+|^\d+[.)]\s+/, '').replace(/\*\*|__|`/g, '').trim())
    .filter(Boolean)
    .slice(0, max)
    .map((line) => (line.length > 110 ? `${line.slice(0, 107).trimEnd()}…` : line));
}

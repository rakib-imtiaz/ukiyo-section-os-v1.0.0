// CSV cells for the files the app lets people download (SEC-19, 2026-12-06).
// The same rule as the Cloud's purchases export (cloud/src/purchases.ts csvCell).

/**
 * A CSV cell: quoted when it holds a comma, quote or line break. A text cell that a spreadsheet
 * would run as a formula (it starts with = + - @, a tab or a carriage return) gets a leading
 * single quote, so it shows as text. Numbers pass as they are.
 */
export function csvCell(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Shapes of the two keys, and helpers that never let a key reach a log line.
import { SELECTORS, toRegExp } from './selectors.js';

const CLIENT_ID = toRegExp(SELECTORS.clientIdValue);
const SECRET = toRegExp(SELECTORS.clientSecretValue);
const CLIENT_ID_IN_TEXT = toRegExp(SELECTORS.clientIdInText);
const SECRET_IN_TEXT = toRegExp(SELECTORS.clientSecretInText);

export const isClientId = (value) => typeof value === 'string' && CLIENT_ID.test(value.trim());
export const isClientSecret = (value) => typeof value === 'string' && SECRET.test(value.trim());

/** Classify a list of input values (the Settings page's inputs, in any order). */
export function pickKeys(values) {
  const list = Array.isArray(values) ? values.filter((v) => typeof v === 'string').map((v) => v.trim()) : [];
  return {
    clientId: list.find((v) => CLIENT_ID.test(v)) ?? null,
    clientSecret: list.find((v) => SECRET.test(v)) ?? null,
  };
}

/** Pull a Client ID and Secret out of free text (fallback when the inputs can't be read). */
export function parseKeysFromText(text) {
  const source = typeof text === 'string' ? text : '';
  return {
    clientId: source.match(CLIENT_ID_IN_TEXT)?.[0] ?? null,
    clientSecret: source.match(SECRET_IN_TEXT)?.[0] ?? null,
  };
}

/** Replace anything key-shaped with dots. Use on every string that could ever be shown or logged. */
export function redact(text) {
  return String(text ?? '')
    .replace(/shpss_[A-Za-z0-9_-]+/g, 'shpss_•••')
    .replace(/\b[0-9a-f]{32}\b/gi, '••••••••');
}

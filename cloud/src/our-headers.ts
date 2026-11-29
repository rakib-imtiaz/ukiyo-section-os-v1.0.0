// Our own request headers: X-Manasites-* since the rename (2026-11-29). Web app servers and desktop
// apps deployed before it send X-ThemeBot-*, so the Cloud reads both. The new spelling wins when it
// carries a value.
import type { Request } from 'express';

export type OurHeader = 'session' | 'client-ip' | 'pass';

export const OUR_HEADER_PREFIXES = ['x-manasites-', 'x-themebot-'] as const;

/** The trimmed value of X-Manasites-<name>, else X-ThemeBot-<name>, else ''. */
export function ourHeader(request: Pick<Request, 'header'>, name: OurHeader): string {
  for (const prefix of OUR_HEADER_PREFIXES) {
    const value = (request.header(`${prefix}${name}`) ?? '').trim();
    if (value) return value;
  }
  return '';
}

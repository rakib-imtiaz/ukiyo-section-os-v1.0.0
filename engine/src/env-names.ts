// Setting names: MANASITES_* since the rename (2026-11-29). The product was ThemeBot, then Vibeport,
// and installed apps, servers and scripts may still set THEMEBOT_* (or VIBEPORT_*). Every reader goes
// through envAny, which reads the new name first and falls back to the old ones.
//
// The new name wins when it is set at all, even to an empty string: a launcher that blanks a setting
// for its child (MANASITES_CLOUD_PUBKEY: '') must win over an old name the shell still carries.
//
// Lives in engine/ because the server, the desktop host and the engine all bundle it (the server and
// the desktop already import from engine/src).

export const NEW_PREFIX = 'MANASITES_';
/** Old prefixes, still read as a fallback. Newest first. */
export const OLD_PREFIXES = ['THEMEBOT_', 'VIBEPORT_'] as const;
/** Every prefix a Manasites setting can have (new first). */
export const ALL_PREFIXES = [NEW_PREFIX, ...OLD_PREFIXES] as const;

type Env = Record<string, string | undefined>;

function suffixOf(name: string) {
  if (!name.startsWith(NEW_PREFIX)) throw new Error(`envAny takes a MANASITES_ name, not "${name}".`);
  return name.slice(NEW_PREFIX.length);
}

/** All spellings of one setting, new first: MANASITES_X, THEMEBOT_X, VIBEPORT_X. */
export function envNames(name: string): string[] {
  const suffix = suffixOf(name);
  return ALL_PREFIXES.map((prefix) => `${prefix}${suffix}`);
}

/** Reads MANASITES_<X>, else THEMEBOT_<X>, else VIBEPORT_<X>. Undefined when none is set. */
export function envAny(name: string, env: Env = process.env): string | undefined {
  for (const key of envNames(name)) if (env[key] !== undefined) return env[key];
  return undefined;
}

/** Removes every spelling of a setting from an env object (for a child process). */
export function deleteEnvAll(env: Env, name: string) {
  for (const key of envNames(name)) delete env[key];
}

/** True when a variable name starts with MANASITES_<rest>, THEMEBOT_<rest> or VIBEPORT_<rest>. */
export function isSettingName(key: string, rest = '') {
  const upper = key.toUpperCase();
  return ALL_PREFIXES.some((prefix) => upper.startsWith(`${prefix}${rest}`));
}

/** The setting's suffix (after the prefix) when `key` is a Manasites setting of any spelling, else null. */
export function settingSuffix(key: string): string | null {
  const upper = key.toUpperCase();
  const prefix = ALL_PREFIXES.find((candidate) => upper.startsWith(candidate));
  return prefix ? key.slice(prefix.length) : null;
}

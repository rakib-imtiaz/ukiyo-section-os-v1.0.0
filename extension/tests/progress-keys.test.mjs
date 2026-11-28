import { describe, expect, it } from 'vitest';
import { createProgress, STEPS, STEP_IDS } from '../lib/progress.js';
import { isClientId, isClientSecret, parseKeysFromText, pickKeys, redact } from '../lib/keys.js';

const ID = '0123456789abcdef0123456789abcdef';
const SECRET = 'shpss_AbC123_def-456';

describe('progress state machine', () => {
  it('lists the steps in the documented order', () => {
    expect(STEP_IDS).toEqual(['open_dashboard', 'create_app', 'set_permissions', 'release', 'install', 'read_keys', 'done']);
    expect(STEPS.every((s) => s.label.length > 0)).toBe(true);
  });

  it('emits progress events with index/total/status', () => {
    const events = [];
    const progress = createProgress((e) => events.push(e));
    progress.start('open_dashboard');
    progress.wait('Sign in please');
    progress.note('Signed in');
    progress.start('create_app', 'Creating');
    progress.start('done', 'Connected');
    expect(events.map((e) => [e.step, e.status])).toEqual([
      ['open_dashboard', 'active'], ['open_dashboard', 'waiting'], ['open_dashboard', 'active'], ['create_app', 'active'], ['done', 'done'],
    ]);
    expect(events[0]).toEqual({ type: 'progress', step: 'open_dashboard', index: 0, total: 7, label: STEPS[0].label, status: 'active', message: STEPS[0].label });
    expect(progress.step).toBe('done');
  });

  it('never goes backwards, rejects unknown steps, and needs a started step to note/wait', () => {
    const progress = createProgress(() => {});
    expect(() => progress.note('x')).toThrow();
    expect(() => progress.wait('x')).toThrow();
    progress.start('release');
    expect(() => progress.start('create_app')).toThrow(/go back/);
    expect(() => progress.start('nope')).toThrow(/Unknown/);
    expect(() => progress.start('release', 'again')).not.toThrow(); // same step = message update
  });

  it('collapses identical repeats and redacts anything key-shaped', () => {
    const events = [];
    const progress = createProgress((e) => events.push(e));
    progress.start('install', 'one');
    progress.note('one');
    progress.note(`leaked ${ID} ${SECRET}`);
    expect(events).toHaveLength(2);
    expect(events[1].message).not.toContain(ID);
    expect(events[1].message).not.toContain(SECRET);
  });

  it('survives a throwing listener (closed port)', () => {
    const progress = createProgress(() => { throw new Error('port closed'); });
    expect(() => progress.start('open_dashboard')).not.toThrow();
  });
});

describe('key parsing', () => {
  it('recognises the two key shapes', () => {
    expect(isClientId(ID)).toBe(true);
    expect(isClientId(ID.toUpperCase())).toBe(true);
    expect(isClientId(ID.slice(1))).toBe(false);
    expect(isClientId(`${ID}0`)).toBe(false);
    expect(isClientSecret(SECRET)).toBe(true);
    expect(isClientSecret('shpat_abc')).toBe(false);
    expect(isClientSecret('••••••••')).toBe(false);
    expect(isClientId(null)).toBe(false);
  });

  it('classifies input values regardless of order', () => {
    expect(pickKeys(['', 'Manasites', SECRET, ` ${ID} `, '••••'])).toEqual({ clientId: ID, clientSecret: SECRET });
    expect(pickKeys(['Manasites', '••••••'])).toEqual({ clientId: null, clientSecret: null });
    expect(pickKeys(null)).toEqual({ clientId: null, clientSecret: null });
  });

  it('pulls keys out of page text as a fallback', () => {
    expect(parseKeysFromText(`Client ID\n${ID}\nClient secret ${SECRET} Copy`)).toEqual({ clientId: ID, clientSecret: SECRET });
    expect(parseKeysFromText('nothing here')).toEqual({ clientId: null, clientSecret: null });
  });

  it('redacts keys from any text', () => {
    const out = redact(`id=${ID} secret=${SECRET}`);
    expect(out).toBe('id=•••••••• secret=shpss_•••');
  });
});

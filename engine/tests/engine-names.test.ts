// Manasites Engine's id and stream fields: "manasites" / `manasites_*` since 2026-12-06. Logs, usage
// lines and saved settings from before carry "themebot" / `themebot_*`, and must still be read.
import { describe, expect, it } from 'vitest';
import { ENGINE_ID, engineField, engineResult, engineSubtype, isEngineId, isFinalReply, normalizeEngineId, withEngineStatus } from '../src/engine-names';
import { Emitter } from '../src/events';

describe('the engine id', () => {
  it('is "manasites"; the old "themebot" is the same engine; nothing else is', () => {
    expect(ENGINE_ID).toBe('manasites');
    expect(isEngineId('manasites')).toBe(true);
    expect(isEngineId('themebot')).toBe(true);
    for (const other of ['claude', 'claude-code', 'Manasites', 'vibeport', '', null, undefined]) expect(isEngineId(other)).toBe(false);
    expect(normalizeEngineId('themebot')).toBe('manasites');
    expect(normalizeEngineId('manasites')).toBe('manasites');
    expect(normalizeEngineId('claude-code')).toBe('claude-code');
  });
});

describe('the stream fields, old and new', () => {
  it('reads the system subtypes manasites_* and themebot_*, not Claude Code\'s own', () => {
    expect(engineSubtype({ type: 'system', subtype: 'manasites_progress' })).toBe('progress');
    expect(engineSubtype({ type: 'system', subtype: 'themebot_progress' })).toBe('progress');
    expect(engineSubtype({ type: 'system', subtype: 'themebot_heartbeat' })).toBe('heartbeat');
    expect(engineSubtype({ type: 'system', subtype: 'init' })).toBeNull();
    expect(engineSubtype({ type: 'system', subtype: 'task_progress' })).toBeNull();
    expect(engineSubtype({ type: 'assistant', subtype: 'manasites_progress' })).toBeNull();
  });

  it('reads the final-count mark and other fields under both names, the new one first', () => {
    expect(isFinalReply({ type: 'assistant', manasites_final: true })).toBe(true);
    expect(isFinalReply({ type: 'assistant', themebot_final: true })).toBe(true);
    expect(isFinalReply({ type: 'assistant' })).toBe(false);
    expect(engineField({ manasites_part: 'compaction', themebot_part: 'declined' }, 'part')).toBe('compaction');
    expect(engineField({ themebot_part: 'declined' }, 'part')).toBe('declined');
  });

  it('reads the result block `manasites`, else the old `themebot`, and changes its status in place', () => {
    expect(engineResult({ type: 'result', manasites: { status: 'budget' } })?.status).toBe('budget');
    expect(engineResult({ type: 'result', themebot: { status: 'aborted' } })?.status).toBe('aborted');
    expect(engineResult({ type: 'result', manasites: { status: 'done' }, themebot: { status: 'old' } })?.status).toBe('done');
    expect(engineResult({ type: 'result' })).toBeUndefined();
    const old = { type: 'result', themebot: { status: 'aborted', tier: 'opus' } };
    expect(withEngineStatus(old, 'success')).toEqual({ type: 'result', themebot: { status: 'success', tier: 'opus' } });
    expect(old.themebot.status).toBe('aborted'); // a copy, not a change
    expect(withEngineStatus({ type: 'result' }, 'success')).toEqual({ type: 'result' });
  });
});

describe('the engine writes only the new names', () => {
  it('init, assistant, progress and heartbeat lines', () => {
    const lines: Array<Record<string, unknown>> = [];
    const emitter = new Emitter((line) => lines.push(JSON.parse(line) as Record<string, unknown>), 'session-1');
    emitter.init('claude-sonnet-5-5', '/w', ['Read']);
    emitter.progress('Checking the page.');
    emitter.heartbeat();
    emitter.assistant({ id: 'msg_1', model: 'claude-sonnet-5-5', content: [], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } } as never, null);
    expect(lines[0]).toMatchObject({ type: 'system', subtype: 'init', engine: 'manasites' });
    expect(lines[1]).toMatchObject({ type: 'system', subtype: 'manasites_progress', text: 'Checking the page.' });
    expect(lines[2]).toMatchObject({ type: 'system', subtype: 'manasites_heartbeat' });
    expect(lines[3]).toMatchObject({ type: 'assistant', manasites_final: true });
    expect(JSON.stringify(lines)).not.toMatch(/themebot/);
  });
});

// Chat workspace v2, the thread and composer features (agent C): pictures (F5), model picker (F6),
// Stop (F7), Try again (F8), Copy (F9), Read aloud (F10), thumbs (F11), mic (F13), empty and error
// states (F21, F22), the quick answer look (F25) and edit in place (F3). Pure helpers and server renders.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PICTURE_TEXT, pastedName, uploadErrorText } from '../src/factory/chat/Attachments';
import { elapsed, inlineParts, modelName, plainText, replyBlocks, speechText } from '../src/factory/chat/chatText';
import { Composer, MIC_FIRST_USE, TEXT_CUT } from '../src/factory/chat/Composer';
import type { ComposerProps, Pricing, ThreadProps } from '../src/factory/chat/contract';
import { coverSquare, fitSize, isPictureType, keepAsIs, MAX_SIDE } from '../src/factory/chat/imageScale';
import { actionError, FEEDBACK_REASONS, NOTE_MAX } from '../src/factory/chat/MessageActions';
import { ModelPicker, modelOptions, planCap } from '../src/factory/chat/ModelPicker';
import { dictationHint, localVoice, micErrorText, micMode, platformOf, speechParts, withSpoken } from '../src/factory/chat/speech';
import { failWords, LONG_REQUEST, matchWords, START_ROWS, Thread } from '../src/factory/chat/Thread';
import { versionsOf } from '../src/factory/chat/versions';
import type { ChatView } from '../src/factory/chatTypes';
import { CHAT_V2_MODELS, chatV2View } from './fixtures/chat-v2';

const noop = () => {};
const clean = (html: string) => html.replace(/<!-- -->/g, '');
const pricingOf = (view: ChatView, app: 'web' | 'desktop' = 'web'): Pricing => ({
  costWord: view.pricing.credits ? 'Cost' : 'AI cost',
  cost: (ai) => (view.pricing.credits ? Math.round(ai * view.pricing.markup * 100) / 100 : ai),
  spentOf: (run) => (view.pricing.credits ? run.chargedUsd : run.aiUsd),
  credits: view.pricing.credits,
  owner: app === 'web' && view.pricing.owner,
});
const thread = (view: ChatView, extra: Partial<ThreadProps> = {}) => {
  const props: ThreadProps = {
    jobId: 'job-chat-v2', app: 'web', view, versions: versionsOf(view), busy: Boolean(view.running), acting: null, shown: null, pricing: pricingOf(view),
    zip: null, differences: [], locked: false, editing: null,
    onApply: noop, onCancel: noop, onRevise: noop, onUndo: noop, onRollBack: noop, onUndoRollback: noop, onView: noop, onCode: noop,
    onSuggest: noop, onEdit: noop, onEditSend: noop, onEditCancel: noop, onRetry: noop, onFeedback: async () => {}, onOpenChat: noop, ...extra,
  };
  return clean(renderToString(createElement(Thread, props)));
};
const composer = (extra: Partial<ComposerProps> = {}) => {
  const view = chatV2View();
  const props: ComposerProps = {
    jobId: 'job-chat-v2', chatId: 'k3', app: 'web', text: '', onText: noop, part: null, pageName: 'Home', phone: false, onClearPart: noop,
    pictures: [], setPictures: noop, maxPictures: 4, maxPictureBytes: 2 * 1024 * 1024, model: 'sonnet', models: CHAT_V2_MODELS, onModel: noop,
    pricing: pricingOf(view), notice: null, locked: false, canSend: false, sending: false, hint: '', onSend: noop, stoppable: false, stopping: false, onStop: noop,
    busyElsewhere: null, onOpenChat: noop, editNote: null, onRollBack: noop, onDismissEditNote: noop, onEditLast: noop, differences: [], onPickDifference: noop,
    onPoint: noop, box: createRef<HTMLTextAreaElement>(), dropZone: createRef<HTMLElement>(), ...extra,
  };
  return clean(renderToString(createElement(Composer, props)));
};
const count = (html: string, text: string) => html.split(text).length - 1;

describe('F5 pictures: the browser makes them smaller before the upload', () => {
  it('keeps the ratio, never grows, and stops at 1,568 px', () => {
    expect(MAX_SIDE).toBe(1568);
    expect(fitSize(6000, 4000)).toEqual({ width: 1568, height: 1045 });
    expect(fitSize(1000, 3136)).toEqual({ width: 500, height: 1568 });
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitSize(5000, 1)).toEqual({ width: 1568, height: 1 });
    expect(coverSquare(1600, 900)).toEqual({ x: 350, y: 0, side: 900 });
  });
  it('sends a small PNG as it is; everything else is made smaller as JPEG', () => {
    expect(keepAsIs('image/png', 500_000, 1200, 800)).toBe(true);
    expect(keepAsIs('image/png', 2_000_000, 1200, 800)).toBe(false);
    expect(keepAsIs('image/png', 500_000, 3000, 800)).toBe(false);
    expect(keepAsIs('image/jpeg', 100_000, 800, 600)).toBe(false);
    expect(isPictureType('image/webp')).toBe(true);
    expect(isPictureType('image/gif')).toBe(false);
  });
  it('says what went wrong in plain words; a route that is not built says so', () => {
    expect(PICTURE_TEXT.many(4)).toBe('You can add 4 pictures to one message.');
    expect(PICTURE_TEXT.privacy).toBe('Pictures go to the AI engine with your request. Do not add passwords or private data.');
    expect(uploadErrorText(Object.assign(new Error('Not built yet'), { status: 501, code: 'NOT_BUILT' }))).toBe('This server cannot take pictures yet.');
    expect(uploadErrorText(Object.assign(new Error('x'), { status: 413 }))).toBe(PICTURE_TEXT.large);
    expect(uploadErrorText(Object.assign(new Error('x'), { status: 415 }))).toBe(PICTURE_TEXT.type);
    expect(pastedName(new File(['x'], 'image.png', { type: 'image/png' }))).toBeNull();
    expect(pastedName(new File(['x'], 'hero-phone.png', { type: 'image/png' }))).toBe('hero-phone.png');
  });
  it('the composer shows each chip with its state, and a pasted text that is too long is cut with a note', () => {
    const html = composer({ pictures: [
      { key: 'a', name: null, thumb: '', status: 'uploading', progress: 0, attachment: null, error: null },
      { key: 'b', name: 'footer.png', thumb: 'data:image/png;base64,AA', status: 'uploading', progress: 0.5, attachment: null, error: null },
      { key: 'c', name: null, thumb: 'data:image/png;base64,AA', status: 'ready', progress: 1, attachment: { id: 'a1', type: 'image/png', bytes: 1, width: 1, height: 1, name: null }, error: null },
      { key: 'd', name: null, thumb: 'data:image/png;base64,AA', status: 'failed', progress: 0, attachment: null, error: 'This server cannot take pictures yet.' },
    ] });
    expect(count(html, 'class="bc-pic ')).toBe(4);
    expect(html).toContain('bc-ring is-wait');
    expect(html).toContain('aria-label="Remove footer.png"');
    expect(html).toContain('This server cannot take pictures yet.');
    expect(TEXT_CUT).toBe('The box holds 2,000 characters. The rest was not pasted.');
    const source = readFileSync('src/factory/chat/Composer.tsx', 'utf8');
    expect(source).toContain('onPaste={paste}');
    expect(source).toContain('useDropZone(');
    expect(readFileSync('src/factory/chat/Attachments.tsx', 'utf8')).toMatch(/api\.chatAttach\(.*api\.chatDetach\(/s);
  });
});

describe('F6 model picker', () => {
  const view = chatV2View();
  it('web: plain labels, Balanced is the default, each shows its plan cap', () => {
    expect(modelOptions(CHAT_V2_MODELS).map((option) => option.id)).toEqual(['haiku', 'sonnet', 'opus']);
    expect(planCap(CHAT_V2_MODELS[1], pricingOf(view))).toBe('$0.75');
    expect(planCap(CHAT_V2_MODELS[2], pricingOf(view), 2)).toBe('$1.86');
    const pill = clean(renderToString(createElement(ModelPicker, { app: 'web', model: 'sonnet', models: CHAT_V2_MODELS, pricing: pricingOf(view), disabled: false, onModel: noop })));
    expect(pill).toContain('>Balanced<');
    expect(pill).toContain('aria-haspopup="menu"');
    expect(modelName('opus', 'web')).toBe('Best quality');
  });
  it('desktop: the model words', () => {
    const pill = clean(renderToString(createElement(ModelPicker, { app: 'desktop', model: 'opus', models: CHAT_V2_MODELS, pricing: pricingOf(view, 'desktop'), disabled: false, onModel: noop })));
    expect(pill).toContain('>Opus<');
    expect(pill).toContain('Model: Best quality · Opus. Change the model');
    expect(modelName('haiku', 'desktop')).toBe('Haiku');
    expect(modelName('sonnet', 'desktop', 'long')).toBe('Balanced · Sonnet');
  });
  it('no models from the server: no picker', () => {
    expect(renderToString(createElement(ModelPicker, { app: 'web', model: 'sonnet', models: [], pricing: pricingOf(view), disabled: false, onModel: noop }))).toBe('');
  });
});

describe('F7 Stop, F8 Try again, F9 Copy, F11 thumbs, F25 quick answer (the open chat k3)', () => {
  it('Stop takes the place of Send while this chat runs', () => {
    expect(composer({ stoppable: true })).toContain('aria-label="Stop"');
    expect(composer({ stoppable: true, stopping: true })).toMatch(/aria-label="Stop"[^>]*disabled=""/);
    expect(composer({ canSend: true, text: 'x' })).toContain('aria-label="Plan it"');
  });
  it('a stopped plan says nothing changed and what the work before the stop cost', () => {
    const html = thread(chatV2View());
    expect(html).toContain('Stopped. Nothing changed.');
    expect(html).toMatch(/You paid \$\d+\.\d\d for the work before the stop\./);
  });
  it('Try again shows on the newest reply only; a quick answer has no thumbs and no AI cost', () => {
    const html = thread(chatV2View());
    expect(count(html, 'aria-label="Try again"')).toBe(1);
    expect(html).toContain('aria-label="Try again with another model"');
    expect(html).toContain('Quick answer · no AI used');
    // The quick answer row has Copy but no thumbs.
    const quick = html.slice(html.indexOf('Quick answer · no AI used'), html.indexOf('</div></div>', html.indexOf('Quick answer · no AI used')) + 12);
    expect(quick).toContain('aria-label="Copy"');
    expect(quick).not.toContain('Good reply');
    expect(count(html, 'aria-label="Copy"')).toBeGreaterThan(3);
  });
  it('thumbs: five reasons, a short note, the saved vote shows pressed', () => {
    expect(FEEDBACK_REASONS.map((reason) => reason.label)).toEqual(['Wrong part of the page', 'Did not do what I asked', 'Broke the layout', 'Too slow', 'Other']);
    expect(NOTE_MAX).toBe(300);
    const html = thread(chatV2View({ chatId: 'k2' }));
    expect(html).toMatch(/aria-label="Remove the thumbs down"[^>]*aria-pressed="true"/);
    expect(actionError(Object.assign(new Error('x'), { status: 501, code: 'NOT_BUILT' }), 'This server cannot save feedback yet.')).toBe('This server cannot save feedback yet.');
    expect(actionError(new TypeError('Failed to fetch'), '')).toBe('No connection. Try again.');
  });
});

describe('F22 errors and F3 edit (chat k2 and k3)', () => {
  it('a waived failed apply: one red note, not charged', () => {
    const html = thread(chatV2View({ chatId: 'k2' }));
    expect(html).toContain('bc-noteline is-bad');
    expect(html).toContain('Not charged');
    expect(count(html, 'The files were put back.')).toBe(1);
    expect(html).toContain('Edited');
  });
  it('failWords and matchWords', () => {
    expect(failWords(null)).toBe('Not applied. The files were put back.');
    expect(failWords('The schema was not valid JSON.')).toBe('Not applied. The schema was not valid JSON. The files were put back.');
    expect(failWords('The schema was not valid JSON. The files were put back.')).toBe('Not applied. The schema was not valid JSON. The files were put back.');
    expect(matchWords({ matched: 3, total: 4 }, { matched: 3, total: 4 })).toBe('Match 75%');
    expect(matchWords({ matched: 3, total: 4 }, { matched: 4, total: 4 })).toBe('Match 75% → 100%');
  });
  it('edit in place: the newest request becomes a box with its pictures, Cancel and Send', () => {
    const html = thread(chatV2View(), { editing: 'm-k3-last' });
    expect(html).toContain('class="bc-edit"');
    expect(html).toMatch(/Sends a new plan\. Costs up to \$\d+\.\d\d\./);
    expect(html).toContain('>Cancel<');
    expect(html).toContain('>Send<');
    expect(count(html, 'class="bc-pic')).toBeGreaterThanOrEqual(2);
  });
  it('a long request is cut to about 10 lines with "Show all"', () => {
    expect(LONG_REQUEST).toBe(600);
  });
});

describe('F21 empty chat', () => {
  it('shows the question, the cost promise, two start rows and the screenshot tip', () => {
    const view = { ...chatV2View(), messages: [] };
    const html = thread(view);
    expect(html).toContain('What do you want to change?');
    for (const row of START_ROWS) expect(html).toContain(row);
    expect(html).toContain('Paste a screenshot and say what is wrong.');
    const locked = thread(view, { locked: true });
    expect(locked).toMatch(/<button type="button" disabled=""[^>]*title="Make the header stay at the top on phones"/);
  });
  it('with differences from the last check, they become the rows', () => {
    const html = thread({ ...chatV2View(), messages: [] }, { differences: [{ id: 'd1', key: 'k', kind: 'missing_section', page: '/', title: 'Missing', text: 'The “Our story” section is missing', accepted: false }] });
    expect(html).toContain('From the last check');
    expect(html).toContain('The “Our story” section is missing');
  });
});

describe('F9 Copy and F10 Read aloud: plain text', () => {
  it('reads paragraphs, lists, bold and code', () => {
    expect(replyBlocks('One.\nTwo.\n\n- a\n- b\n1. c')).toEqual([{ kind: 'text', text: 'One. Two.' }, { kind: 'list', ordered: false, items: ['a', 'b'] }, { kind: 'list', ordered: true, items: ['c'] }]);
    expect(inlineParts('Use **bold** and `code`.').map((part) => part.kind)).toEqual(['plain', 'bold', 'plain', 'code', 'plain']);
    expect(plainText('Use **bold**.\n- `a.liquid`')).toBe('Use bold.\n\n- a.liquid');
    expect(speechText('Here is the plan.', { summary: 'Bold prices', steps: ['Prices in bold', 'No borders.'] })).toBe('Here is the plan. The plan: Bold prices. Step 1: Prices in bold. Step 2: No borders.');
  });
  it('speaks in short parts with a local voice only', () => {
    const long = 'This is a sentence. '.repeat(40);
    const parts = speechParts(long);
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) expect(part.length).toBeLessThanOrEqual(220);
    expect(localVoice([{ lang: 'en-US', localService: false, default: true }])).toBeNull();
    expect(localVoice([{ lang: 'en-US', localService: true, default: false }])).not.toBeNull();
    expect(readFileSync('src/factory/chat/speech.ts', 'utf8')).toContain('speechSynthesis');
  });
});

describe('F13 mic', () => {
  it('web: the browser speech input; desktop: the system dictation (Win+H, Mac Edit menu)', () => {
    expect(micMode('web', true, 'windows')).toBe('browser');
    expect(micMode('web', false, 'windows')).toBeNull();
    expect(micMode('desktop', false, 'windows')).toBe('system');
    expect(micMode('desktop', false, 'mac')).toBe('system');
    expect(micMode('desktop', true, 'other')).toBeNull();
    expect(platformOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
    expect(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')).toBe('mac');
    expect(dictationHint('windows')).toBe('Press Windows + H to dictate.');
    expect(dictationHint('mac')).toBe('Edit → Start Dictation, or press the microphone key.');
  });
  it('plain errors, spoken words added after the typed text, 2,000 characters at most', () => {
    expect(micErrorText('aborted')).toBeNull();
    expect(micErrorText('not-allowed')).toBe('The browser blocked the microphone. Allow it in the address bar.');
    expect(micErrorText('no-speech')).toBe('No speech was heard. Try again.');
    expect(withSpoken('Make the footer', 'links bigger')).toBe('Make the footer links bigger');
    expect(withSpoken('', 'hello')).toBe('hello');
    expect(withSpoken('x'.repeat(1999), 'abc')).toHaveLength(2000);
    expect(MIC_FIRST_USE).toBe('Your browser turns speech into text. The sound goes to the browser’s speech service.');
    expect(readFileSync('src/factory/chat/speech.ts', 'utf8')).toMatch(/SpeechRecognition/);
  });
});

describe('wording and motion rules for the chat files', () => {
  const dir = 'src/factory/chat';
  const mine = ['Thread.tsx', 'Composer.tsx', 'chatText.tsx', 'Attachments.tsx', 'ModelPicker.tsx', 'MessageActions.tsx', 'speech.ts', 'imageScale.ts', 'chat-thread.css'];
  it('every file is there; none names a vendor', () => {
    const files = readdirSync(dir);
    for (const file of mine) expect(files).toContain(file);
    for (const file of mine) expect(readFileSync(join(dir, file), 'utf8')).not.toMatch(/Claude|Kimi/);
  });
  it('Calm and reduced motion stop every animation in the thread and the composer', () => {
    const css = readFileSync(join(dir, 'chat-thread.css'), 'utf8');
    expect(css).toMatch(/:root\[data-motion='off'\] :is\(\.bc-thread, \.bc-composer, \.bc-viewer[^{]*\{ animation: none !important; transition: none !important; \}/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^}]*\}\s*:is\(\.bc-thread, \.bc-composer, \.bc-viewer[^{]*\{ animation: none !important; transition: none !important; \}/);
    expect(css).toMatch(/\.bc-round \{[^}]*border-radius: 999px;/);
    expect(elapsed(42_000)).toBe('0:42');
    expect(elapsed(3_723_000)).toBe('1:02:03');
  });
});

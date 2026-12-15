// Speech in the build chat (chat workspace v2, F10 and F13). No server call and no AI call.
// - Read aloud: the browser's speech output, with a voice that is on the device (localService), so the
//   text does not leave the computer. One reply at a time. Works in the web app and the desktop app.
// - Mic, web app: the browser's speech input (Chrome, Edge). The words go into the box; the person
//   checks them and sends. The sound goes to the browser maker's speech service (the first-use line says so).
// - Mic, desktop app: browser speech input cannot work there (no speech service, and the app refuses
//   page permissions). The button keeps the focus in the box and names the system's own dictation key.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { AppKind } from './contract';

// --- Read aloud ------------------------------------------------------------------------------------

let speakingId: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function synth(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null;
}

/** The voice to use: on the device only, English first (the replies are English), the system default next. */
export function localVoice(voices: Array<Pick<SpeechSynthesisVoice, 'lang' | 'localService' | 'default'>>, lang = 'en-US') {
  const local = voices.filter((voice) => voice.localService);
  const wanted = lang.toLowerCase();
  const base = wanted.split('-')[0];
  return local.find((voice) => voice.lang.toLowerCase() === wanted)
    ?? local.find((voice) => voice.lang.toLowerCase().startsWith(base))
    ?? local.find((voice) => voice.default)
    ?? local[0]
    ?? null;
}

function pickVoice(): SpeechSynthesisVoice | null {
  const speech = synth();
  if (!speech) return null;
  const lang = typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('en') ? navigator.language : 'en-US';
  return localVoice(speech.getVoices(), lang) as SpeechSynthesisVoice | null;
}

/** Splits text into parts of at most `max` characters at sentence ends (long single utterances stop early in some browsers). */
export function speechParts(text: string, max = 220): string[] {
  const sentences = text.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]*\s*/g) ?? [];
  const parts: string[] = [];
  let part = '';
  for (const sentence of sentences) {
    if (part && (part + sentence).length > max) { parts.push(part.trim()); part = ''; }
    if (sentence.length > max) {
      for (let at = 0; at < sentence.length; at += max) parts.push(sentence.slice(at, at + max).trim());
      continue;
    }
    part += sentence;
  }
  if (part.trim()) parts.push(part.trim());
  return parts.filter(Boolean);
}

/** Reads `text` aloud. Stops what was reading. `id` marks the reply (for the "Stop reading" state). */
export function speak(id: string, text: string): boolean {
  const speech = synth();
  const voice = pickVoice();
  if (!speech || !voice) return false;
  speech.cancel();
  const parts = speechParts(text);
  if (!parts.length) return false;
  speakingId = id;
  emit();
  parts.forEach((part, index) => {
    const utterance = new SpeechSynthesisUtterance(part);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    if (index === parts.length - 1) utterance.onend = () => { if (speakingId === id) { speakingId = null; emit(); } };
    utterance.onerror = () => { if (speakingId === id) { speakingId = null; emit(); } };
    speech.speak(utterance);
  });
  return true;
}

export function stopSpeaking() {
  synth()?.cancel();
  if (speakingId !== null) { speakingId = null; emit(); }
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** True while the reply `id` is being read. */
export function useSpeaking(id: string): boolean {
  return useSyncExternalStore(subscribe, () => speakingId === id, () => false);
}

/** True when the device has a local voice (the button is hidden when it has none). Voices load late in Chrome. */
export function useCanSpeak(): boolean {
  const [can, setCan] = useState(false);
  useEffect(() => {
    const speech = synth();
    if (!speech) return;
    const check = () => setCan(Boolean(pickVoice()));
    check();
    speech.addEventListener?.('voiceschanged', check);
    return () => speech.removeEventListener?.('voiceschanged', check);
  }, []);
  return can;
}

// --- Mic -------------------------------------------------------------------------------------------

/** The browser's speech input, when it has one. */
interface Recognition extends EventTarget {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export type Platform = 'windows' | 'mac' | 'other';
export function platformOf(agent = typeof navigator !== 'undefined' ? navigator.userAgent : ''): Platform {
  if (/Windows/i.test(agent)) return 'windows';
  if (/Macintosh|Mac OS X/i.test(agent)) return 'mac';
  return 'other';
}

/** 'browser': the browser's speech input (web app). 'system': the system's dictation (desktop app on
 *  Windows or a Mac). null: no mic button (another browser, or a computer with no system dictation). */
export type MicMode = 'browser' | 'system' | null;
export function micMode(app: AppKind, hasRecognition = Boolean(recognitionCtor()), platform = platformOf()): MicMode {
  if (app === 'desktop') return platform === 'other' ? null : 'system';
  return hasRecognition ? 'browser' : null;
}

/** The system dictation hint (desktop app; also the web app when the page may not use the microphone). */
export function dictationHint(platform = platformOf()): string {
  return platform === 'mac' ? 'Edit → Start Dictation, or press the microphone key.' : 'Press Windows + H to dictate.';
}

/** The page may use the microphone (the web app's Permissions-Policy can switch it off). Unknown = true. */
export function pageAllowsMic(): boolean {
  if (typeof document === 'undefined') return true;
  const policy = (document as unknown as { permissionsPolicy?: { allowsFeature(name: string): boolean }; featurePolicy?: { allowsFeature(name: string): boolean } });
  const check = policy.permissionsPolicy ?? policy.featurePolicy;
  try { return check ? check.allowsFeature('microphone') : true; } catch { return true; }
}

/** The words for a speech input error (null: the person stopped it). */
export function micErrorText(code: string): string | null {
  if (code === 'aborted') return null;
  if (code === 'not-allowed' || code === 'service-not-allowed') return 'The browser blocked the microphone. Allow it in the address bar.';
  if (code === 'no-speech') return 'No speech was heard. Try again.';
  if (code === 'audio-capture') return 'No microphone was found.';
  return 'Speech input stopped. Try again.';
}

export interface Listening { stop: () => void }

/** Starts the browser's speech input. `onText` gets everything heard so far (final and still-changing
 *  words); `onEnd` gets an error text, or null. */
export function listen(onText: (heard: string) => void, onEnd: (error: string | null) => void): Listening | null {
  const Ctor = recognitionCtor();
  if (!Ctor) return null;
  const recognition = new Ctor();
  recognition.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';
  recognition.continuous = true;
  recognition.interimResults = true;
  let error: string | null = null;
  recognition.onresult = (event) => {
    let heard = '';
    for (let index = 0; index < event.results.length; index += 1) heard += event.results[index][0]?.transcript ?? '';
    onText(heard.replace(/\s+/g, ' ').trim());
  };
  recognition.onerror = (event) => { error = micErrorText(event.error); };
  recognition.onend = () => onEnd(error);
  try { recognition.start(); } catch { return null; }
  return { stop: () => { try { recognition.stop(); } catch { /* already ended */ } } };
}

/** The box text with the spoken words added after what was there (one space between). */
export function withSpoken(before: string, heard: string, max = 2000): string {
  if (!heard) return before.slice(0, max);
  const glue = before && !/\s$/.test(before) ? ' ' : '';
  return `${before}${glue}${heard}`.slice(0, max);
}

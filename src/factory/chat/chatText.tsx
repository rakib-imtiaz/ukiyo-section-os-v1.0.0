// The text of the build chat (chat workspace v2). The AI engine writes replies with a little Markdown:
// **bold**, `file names`, "- " bullets and "1. " steps. This turns that small set into text, bold,
// code and lists. Nothing else is read as Markdown and no HTML is made from the text (React escapes
// it), so a reply can never add markup to the page. The old helper (../chatText.tsx) stays for old code.
// Also: the plain text for Copy and Read aloud (no ** marks), and short labels for times and models.
import { Fragment, type ReactNode } from 'react';
import type { ChatModel } from '../chatTypes';
import { MODEL_LABELS, type AppKind } from './contract';

export type ReplyBlock = { kind: 'text'; text: string } | { kind: 'list'; ordered: boolean; items: string[] };

const BULLET = /^\s*[-*•]\s+/;
const STEP = /^\s*\d+[.)]\s+/;

/** The reply as paragraphs and lists. Empty lines split paragraphs; list lines next to each other form one list. */
export function replyBlocks(text: string): ReplyBlock[] {
  const blocks: ReplyBlock[] = [];
  for (const raw of text.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    const last = blocks[blocks.length - 1];
    if (!line) { blocks.push({ kind: 'text', text: '' }); continue; }
    const ordered = STEP.test(line);
    if (ordered || BULLET.test(line)) {
      const item = line.replace(ordered ? STEP : BULLET, '');
      if (last?.kind === 'list' && last.ordered === ordered) last.items.push(item);
      else blocks.push({ kind: 'list', ordered, items: [item] });
    } else if (last?.kind === 'text' && last.text) last.text += ` ${line}`;
    else blocks.push({ kind: 'text', text: line });
  }
  return blocks.filter((block) => block.kind === 'list' || block.text);
}

/** **bold** and `code` parts of one line. A lone "**" or "`" stays as it is. */
export function inlineParts(line: string): Array<{ text: string; kind: 'plain' | 'bold' | 'code' }> {
  const parts: Array<{ text: string; kind: 'plain' | 'bold' | 'code' }> = [];
  const pattern = /\*\*([^*]+?)\*\*|`([^`]+?)`/g;
  let at = 0;
  for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
    if (match.index > at) parts.push({ text: line.slice(at, match.index), kind: 'plain' });
    parts.push(match[1] != null ? { text: match[1], kind: 'bold' } : { text: match[2], kind: 'code' });
    at = match.index + match[0].length;
  }
  if (at < line.length) parts.push({ text: line.slice(at), kind: 'plain' });
  return parts;
}

const Inline = ({ line }: { line: string }) => (
  <>{inlineParts(line).map((part, index) => (part.kind === 'bold' ? <b key={index}>{part.text}</b> : part.kind === 'code' ? <code key={index}>{part.text}</code> : <Fragment key={index}>{part.text}</Fragment>))}</>
);

/** An AI engine reply: paragraphs, bold, code and lists. */
export function ReplyText({ text, className }: { text: string; className?: string }): ReactNode {
  const blocks = replyBlocks(text);
  if (!blocks.length) return null;
  return (
    <div className={['bc-reply', className].filter(Boolean).join(' ')}>
      {blocks.map((block, index) => {
        if (block.kind === 'text') return <p key={index}><Inline line={block.text} /></p>;
        const items = block.items.map((item, at) => <li key={at}><Inline line={item} /></li>);
        return block.ordered ? <ol key={index}>{items}</ol> : <ul key={index}>{items}</ul>;
      })}
    </div>
  );
}

/** The text without Markdown marks, for Copy and Read aloud. Lists keep "- " and "1. ". */
export function plainText(text: string): string {
  return replyBlocks(text).map((block) => {
    const clean = (line: string) => inlineParts(line).map((part) => part.text).join('');
    if (block.kind === 'text') return clean(block.text);
    return block.items.map((item, index) => `${block.ordered ? `${index + 1}.` : '-'} ${clean(item)}`).join('\n');
  }).join('\n\n');
}

/** What Read aloud says: the text, then a plan's summary and steps (not the file names). */
export function speechText(text: string, plan?: { summary: string; steps: string[] } | null): string {
  const lines = [plainText(text)];
  if (plan?.summary) lines.push(`The plan: ${plan.summary.replace(/\.$/, '')}.`);
  if (plan?.steps.length) lines.push(plan.steps.map((step, index) => `Step ${index + 1}: ${step.replace(/\.$/, '')}.`).join(' '));
  return lines.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

/** The model as the person sees it. Web: the plain label only ("Balanced"). Desktop: 'short' is the
 *  model word ("Sonnet"), 'long' is both ("Balanced · Sonnet"). */
export function modelName(model: ChatModel, app: AppKind, form: 'short' | 'long' = 'short'): string {
  const words = MODEL_LABELS[model] ?? MODEL_LABELS.sonnet;
  if (app === 'web') return words.label;
  return form === 'long' ? `${words.label} · ${words.word}` : words.word;
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "14:32" today, "Dec 11, 14:32" on other days (the person's own clock style). */
export function when(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return sameDay(date, now) ? time : `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`;
}

/** "0:42", "12:05", "1:02:09" from milliseconds. */
export function elapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

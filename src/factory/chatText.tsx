// The AI engine writes its chat replies with a little Markdown: **bold** labels and "- " bullet lines.
// The chat showed them raw ("- **Menu:** The logo now sits…", seen 2026-12-09). This turns that small
// subset into text, bold and a list. Nothing else is read as Markdown, and no HTML is ever made from
// the text (React escapes it), so a reply can never add markup to the page.
import { Fragment, type ReactNode } from 'react';

export type ReplyBlock = { kind: 'text'; text: string } | { kind: 'list'; items: string[] };

const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

/** The reply as paragraphs and lists. Empty lines split paragraphs; bullet lines next to each other form one list. */
export function replyBlocks(text: string): ReplyBlock[] {
  const blocks: ReplyBlock[] = [];
  for (const raw of text.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    const last = blocks[blocks.length - 1];
    if (!line) { blocks.push({ kind: 'text', text: '' }); continue; }
    if (BULLET.test(line)) {
      const item = line.replace(BULLET, '');
      if (last?.kind === 'list') last.items.push(item); else blocks.push({ kind: 'list', items: [item] });
    } else if (last?.kind === 'text' && last.text) last.text += ` ${line}`;
    else blocks.push({ kind: 'text', text: line });
  }
  return blocks.filter((block) => block.kind === 'list' || block.text);
}

/** **bold** parts of one line; a lone "**" stays as it is. */
export function boldParts(line: string): Array<{ text: string; bold: boolean }> {
  const parts: Array<{ text: string; bold: boolean }> = [];
  const pattern = /\*\*([^*]+?)\*\*/g;
  let at = 0;
  for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
    if (match.index > at) parts.push({ text: line.slice(at, match.index), bold: false });
    parts.push({ text: match[1], bold: true });
    at = match.index + match[0].length;
  }
  if (at < line.length) parts.push({ text: line.slice(at), bold: false });
  return parts;
}

const Inline = ({ line }: { line: string }) => (
  <>{boldParts(line).map((part, index) => (part.bold ? <b key={index}>{part.text}</b> : <Fragment key={index}>{part.text}</Fragment>))}</>
);

/** An AI engine reply: paragraphs, bold labels and bullet lists. */
export function ReplyText({ text, className }: { text: string; className?: string }): ReactNode {
  const blocks = replyBlocks(text);
  return (
    <div className={['bc-reply', className].filter(Boolean).join(' ')}>
      {blocks.map((block, index) => (block.kind === 'list'
        ? <ul key={index}>{block.items.map((item, at) => <li key={at}><Inline line={item} /></li>)}</ul>
        : <p key={index}><Inline line={block.text} /></p>))}
    </div>
  );
}

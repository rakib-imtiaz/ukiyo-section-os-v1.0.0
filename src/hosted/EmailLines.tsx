// Any e-mail, any length, shown whole and calm (owner 2026-12-09: "any length of email should
// show", "is it looking professional at all?"). Two lines, split at the "@": the name, then
// "@domain" in a quieter colour. Never a break inside a word.
// - `glide` (the side rail): each line stays on one line. A line that is too long fades at its end,
//   and while the row is hovered or focused it glides left to show the rest, then back.
// - no `glide` (account menu, phone sheet): the lines wrap, only after . _ - + unless one piece is
//   longer than the whole line.
// Styles: clean.css "Account row", matchmark.css (.mm-more__who).
import { Fragment, useEffect, useRef } from 'react';

export function splitEmail(email: string): { name: string; domain: string | null } {
  const at = email.lastIndexOf('@');
  if (at <= 0 || at === email.length - 1) return { name: email, domain: null };
  return { name: email.slice(0, at), domain: email.slice(at + 1) };
}

/** The text with a soft break point after each . _ - + so a long part wraps at a natural place. */
export function breakable(text: string) {
  return text.split(/(?<=[._+-])/).map((part, index) => <Fragment key={index}>{index > 0 && <wbr />}{part}</Fragment>);
}

/** Measure each line: how far it must glide to show its end (0 when it fits). */
export function measureGlide(box: HTMLElement | null) {
  box?.querySelectorAll<HTMLElement>('.cs-email__line').forEach((line) => {
    const text = line.firstElementChild as HTMLElement | null;
    const over = text ? Math.max(0, Math.ceil(text.scrollWidth - line.clientWidth)) : 0;
    line.classList.toggle('is-over', over > 0);
    line.style.setProperty('--over', `${-over}px`);
    // About 40 px a second feels like reading speed; never under 0.5 s or over 3 s.
    line.style.setProperty('--glide', `${Math.round(Math.min(3000, Math.max(500, over * 25)))}ms`);
  });
}

export function EmailLines({ email, glide = false }: { email: string; glide?: boolean }) {
  const { name, domain } = splitEmail(email);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!glide) return undefined;
    const node = box.current;
    let frame = 0;
    const again = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => measureGlide(node)); };
    again();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(again);
    if (node) observer?.observe(node);
    void document.fonts?.ready.then(again).catch(() => {});
    return () => { observer?.disconnect(); cancelAnimationFrame(frame); };
  }, [glide, email]);
  return (
    <span ref={box} className={`cs-email${glide ? ' is-glide' : ''}`}>
      <b className="cs-email__line cs-email__name"><span>{glide ? name : breakable(name)}</span></b>
      {domain && <span className="cs-email__line cs-email__domain"><span><i>@</i>{glide ? domain : breakable(domain)}</span></span>}
    </span>
  );
}

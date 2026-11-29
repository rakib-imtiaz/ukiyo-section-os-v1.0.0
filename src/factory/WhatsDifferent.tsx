// "What's still different": the latest check's differences in plain words, grouped by page, the page
// with the most first. Each item has three actions:
//   Show me   → Compare, at that page, with the difference picked.
//   Fix this  → a fix round (the AI works on every open difference; accepted ones are skipped).
//   It's fine → marks it accepted (saved per build); the fixer must skip it. Undo is one click.
// The check's raw list (kinds, ids, measurements) sits behind "Developer view".
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, ChevronDown, Eye, ThumbsUp, Undo2, Wand2 } from 'lucide-react';
import { api } from './api';
import { groupDifferences, type PageDifferences } from './differences';
import { Skeleton, useToast } from './ui';
import type { InteractionsReport, QaIssue, SectionsReport } from './types';

/** Newest round that has a sections/interactions report. */
function latestRound(reports: string[]): number | null {
  let latest: number | null = null;
  for (const name of reports) {
    const match = /^factory\/(?:sections|interactions)-(\d+)\.json$/.exec(name);
    if (match) latest = Math.max(latest ?? 0, Number(match[1]));
  }
  return latest;
}

const PAGES_FIRST = 5;   // pages shown before "Show N more pages"
const ITEMS_FIRST = 3;   // items per page before "N more on this page"

export function WhatsDifferent({ jobId, reports, canFix, fixing, onShowMe, onFix, developerView }: {
  jobId: string; reports: string[];
  /** A fix round may start now (the build is resting and has been checked). */
  canFix: boolean;
  fixing: boolean;
  onShowMe: (route: string, issueId: string) => void;
  onFix: () => void;
  developerView: ReactNode;
}) {
  const toast = useToast();
  const round = useMemo(() => latestRound(reports), [reports]);
  const [issues, setIssues] = useState<{ round: number; list: QaIssue[] } | null>(null);
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  const [allPages, setAllPages] = useState(false);
  const [openPages, setOpenPages] = useState<Set<string>>(new Set());
  const [developer, setDeveloper] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    if (round == null) return;
    let alive = true;
    void Promise.all([
      api.reportJson<SectionsReport>(jobId, `factory/sections-${round}.json`).catch(() => null),
      api.reportJson<InteractionsReport>(jobId, `factory/interactions-${round}.json`).catch(() => null),
    ]).then(([sections, interactions]) => {
      // Informational items (extra links on Shopify, …) don't count against the match: developer view only.
      if (alive) setIssues({ round, list: [...(sections?.issues ?? []), ...(interactions?.issues ?? [])] });
    });
    return () => { alive = false; };
  }, [jobId, round]);

  useEffect(() => {
    let alive = true;
    void api.acceptedIssues(jobId).then((answer) => { if (alive) setAccepted(new Set(answer.issues.map((entry) => entry.key))); }).catch(() => {});
    return () => { alive = false; };
  }, [jobId]);

  const groups = useMemo<PageDifferences[]>(() => (issues ? groupDifferences(issues.list, accepted) : []), [issues, accepted]);
  const open = groups.reduce((sum, group) => sum + group.open.length, 0);
  const acceptedCount = groups.reduce((sum, group) => sum + group.accepted.length, 0);

  const mark = async (change: { accept?: Array<{ kind: string; page: string; title: string }>; undo?: string[] }, key: string) => {
    setBusyKey(key);
    try { const answer = await api.setAcceptedIssues(jobId, change); setAccepted(new Set(answer.issues.map((entry) => entry.key))); }
    catch (error) { toast.push({ title: 'Could not save that', detail: error instanceof Error ? error.message : undefined, variant: 'destructive' }); }
    finally { setBusyKey(null); }
  };

  if (round == null) return <p className="wd-empty">Nothing to show yet. Differences appear here after the first check compares the theme with your website.</p>;
  if (!issues || issues.round !== round) return <Skeleton className="h-40 w-full" />;

  const shown = allPages ? groups : groups.slice(0, PAGES_FIRST);
  return (
    <div className="wd">
      <div className="wd-head">
        <div>
          <p className="wd-title">{open === 0 ? 'Nothing left to fix' : `${open} thing${open === 1 ? '' : 's'} still different`}</p>
          <p className="wd-sub">
            From check round {round}. {open > 0 ? 'Look at each one: fix it, or mark it fine if it doesn’t matter to you. Fixes skip what you mark fine.' : 'Every difference the check found is fixed or marked fine.'}
          </p>
        </div>
        {open > 0 && (
          <button type="button" className="jd-btn jd-btn--primary" disabled={!canFix || fixing} onClick={onFix} title={canFix ? 'One AI round on everything still open, then a new check' : 'Fixes start when the build is not running'}>
            <Wand2 /> {fixing ? 'Fixing…' : 'Fix what’s left'}
          </button>
        )}
      </div>

      {open === 0 && (
        <div className="wd-done"><CheckCircle2 /> <span>{acceptedCount ? `${acceptedCount} marked fine by you.` : 'The theme matched everything that was checked.'}</span></div>
      )}

      {shown.filter((group) => group.open.length > 0).map((group) => {
        const expanded = openPages.has(group.page);
        const items = expanded ? group.open : group.open.slice(0, ITEMS_FIRST);
        return (
          <section key={group.page} className="wd-page" aria-label={group.label}>
            <h4 className="wd-page__name">{group.label} <span>{group.open.length}</span></h4>
            <ul>
              {items.map((item) => (
                <li key={item.id} className="wd-item">
                  <p>{item.text}</p>
                  <div className="wd-item__actions">
                    <button type="button" onClick={() => onShowMe(item.page, item.id)}><Eye /> Show me</button>
                    <button type="button" disabled={!canFix || fixing} title={canFix ? 'Starts a fix round. It works on every open difference on this list.' : 'Fixes start when the build is not running'} onClick={onFix}><Wand2 /> Fix this</button>
                    <button type="button" disabled={busyKey === item.key} title="It doesn’t matter to me: the fixer leaves it as it is" onClick={() => void mark({ accept: [{ kind: item.kind, page: item.page, title: item.title }] }, item.key)}><ThumbsUp /> It’s fine</button>
                  </div>
                </li>
              ))}
            </ul>
            {group.open.length > ITEMS_FIRST && (
              <button type="button" className="wd-more" onClick={() => setOpenPages((set) => { const next = new Set(set); if (next.has(group.page)) next.delete(group.page); else next.add(group.page); return next; })}>
                <ChevronDown className={expanded ? 'is-open' : ''} /> {expanded ? 'Show fewer' : `${group.open.length - ITEMS_FIRST} more on this page`}
              </button>
            )}
          </section>
        );
      })}
      {!allPages && groups.filter((group) => group.open.length > 0).length > PAGES_FIRST && (
        <button type="button" className="wd-more" onClick={() => setAllPages(true)}><ChevronDown /> Show {groups.filter((group) => group.open.length > 0).length - PAGES_FIRST} more pages</button>
      )}

      {acceptedCount > 0 && (
        <details className="wd-accepted">
          <summary>Marked fine by you ({acceptedCount})</summary>
          <ul>
            {groups.flatMap((group) => group.accepted.map((item) => (
              <li key={item.id}>
                <span><b>{group.label}:</b> {item.text}</span>
                <button type="button" disabled={busyKey === item.key} onClick={() => void mark({ undo: [item.key] }, item.key)}><Undo2 /> Undo</button>
              </li>
            )))}
          </ul>
        </details>
      )}

      <div className="wd-dev">
        <button type="button" className="wd-more" aria-expanded={developer} onClick={() => setDeveloper((value) => !value)}>
          <ChevronDown className={developer ? 'is-open' : ''} /> Developer view: the check’s raw list
        </button>
        {developer && <div className="wd-dev__body">{developerView}</div>}
      </div>
    </div>
  );
}

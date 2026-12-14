// The hero's build route (owner 2026-12-08: "add animations here, interactive animation here"). The
// steps every build goes through, as one line; each build sits on it as a round picture of its
// website, at the step it is on now. Real data only (the job list), no decoration:
// - on load the line draws, the steps tick in, and each build slides from the start to its step;
// - a running build has a turning lime ring and leans toward its next step; one that needs the owner
//   has an amber ring;
// - hover (or focus) a build: its name, step and match, and its card below lights up; click opens it;
// - the pointer on the line: a hairline follows it and the nearest step lights up.
// Styles: src/hosted/clean.css ("Build route"). Motion stops with "reduce motion" and Calm.
import { useRef, useState, type CSSProperties } from 'react';
import { api } from './api';
import { STATUS_META, isBuilding, statGroup, type Job } from './types';
import { matchPct } from './match';

export const ROUTE_STEPS = ['Waiting', 'Copying', 'Checking', 'Fixing', 'Finished'] as const;
/** Builds shown on one step; the rest are a "+N" (over 99: "99+", so it fits the circle). Three, so
 *  that neighbouring steps never run into each other (clean.css, .cs-route__track). */
const MAX_AT_STEP = 3;
const style = (vars: Record<string, string | number>) => vars as CSSProperties;
/** Which way the builds on one step spread: right from the first step, left from the last, else both ways. */
const align = (step: number) => (step === 0 ? 0 : step === ROUTE_STEPS.length - 1 ? 1 : 0.5);

/**
 * The step a build is on: where it works now, or where its work stopped. A build that was checked,
 * or stopped at its check, rests on Checking; one stopped while its theme was built, on Copying.
 * Fixing is only a build fixing right now. (Before 2026-12-11 any build with a check round rested on
 * Fixing: three stopped builds showed as "Fixing 3", and none of them had run a fix.)
 */
export function stepOf(job: Pick<Job, 'status' | 'iteration' | 'last_score'>): number {
  switch (job.status) {
    case 'queued': case 'draft': return 0;
    case 'scaffolding': case 'cloning': return 1;
    case 'qa_running': return 2;
    case 'fixing': return 3;
    case 'converged': case 'checked': return 4;
    default: return job.iteration > 0 || job.last_score != null ? 2 : job.status === 'paused' ? 0 : 1;
  }
}

/** On the route: every build but the ones the owner stopped (they are on no step; the "Stopped"
 *  count beside the route has them). */
export const onRoute = (job: Pick<Job, 'status'>) => job.status !== 'canceled';

/** The number under a step: the builds there now, waiting, working or finished. A build that stopped
 *  on a middle step shows there (amber when it needs you) but is not counted, so "Fixing 3" always
 *  means three builds fixing now. */
export const countedAt = (job: Pick<Job, 'status' | 'running'>, step: number) => step === 0 || step === ROUTE_STEPS.length - 1 || isBuilding(job);

type Tone = 'now' | 'need' | 'done' | 'rest';
function toneOf(job: Job): Tone {
  if (isBuilding(job)) return 'now';
  const group = statGroup(job.status);
  if (group === 'attention') return 'need';
  if (group === 'converged') return 'done';
  return 'rest';
}

/** The words over a build: its name, where it is, and its match when it has one. */
function tipOf(job: Job) {
  const parts = [job.name, STATUS_META[job.status]?.label ?? job.status];
  if (job.last_score != null) parts.push(`${matchPct(job.last_score)}% match`);
  return parts.join(' · ');
}

/** Lights up the build's card in the list below (and lets it go again). */
function spot(id: string, on: boolean) {
  document.querySelector(`.cs-card[data-job="${CSS.escape(id)}"]`)?.classList.toggle('is-spot', on);
}

export function BuildRoute({ jobs, onOpen }: { jobs: Job[]; onOpen: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const shownJobs = jobs.filter(onRoute);
  if (!shownJobs.length) return null;

  const byStep: Job[][] = ROUTE_STEPS.map(() => []);
  for (const job of shownJobs) byStep[stepOf(job)].push(job);
  // Running builds and builds that need the owner first, so they are never hidden behind a "+N".
  const rank = (job: Job) => ({ now: 0, need: 1, done: 2, rest: 3 })[toneOf(job)];
  for (const list of byStep) list.sort((a, b) => rank(a) - rank(b));

  let order = 0;
  const point = (event: React.PointerEvent<HTMLDivElement>) => {
    const track = box.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    track.style.setProperty('--px', `${x}px`);
    const next = Math.round((x / rect.width) * (ROUTE_STEPS.length - 1));
    if (next !== near) setNear(next);
  };
  const lit = (step: number) => near === step || hovered === step;

  return (
    <div className={`cs-route cs-rise${near != null ? ' is-pointing' : ''}`} style={style({ '--i': 8 })}>
      <div ref={box} className="cs-route__track" onPointerMove={point} onPointerLeave={() => setNear(null)}>
        <span className="cs-route__line" aria-hidden />
        <span className="cs-route__cursor" aria-hidden />
        {ROUTE_STEPS.map((name, step) => (
          <span key={name} className={`cs-route__stop${lit(step) ? ' is-lit' : ''}`} style={style({ '--x': step * 25, '--s': step })} aria-hidden />
        ))}
        {byStep.map((list, step) => {
          const shown = list.slice(0, MAX_AT_STEP);
          const more = list.length - shown.length;
          const count = shown.length + (more > 0 ? 1 : 0);
          return [
            ...shown.map((job, k) => {
              const tone = toneOf(job);
              const tip = step === 0 ? ' tip-right' : step === ROUTE_STEPS.length - 1 ? ' tip-left' : '';
              return (
                <button key={job.id} type="button" className={`cs-route__bead is-${tone}${tip}`} data-tip={tipOf(job)}
                  style={style({ '--x': step * 25, '--k': k, '--n': count, '--a': align(step), '--o': order++ })}
                  onClick={() => onOpen(job.id)} aria-label={`Open ${tipOf(job)}`}
                  onPointerEnter={() => { setHovered(step); spot(job.id, true); }} onPointerLeave={() => { setHovered(null); spot(job.id, false); }}
                  onFocus={() => { setHovered(step); spot(job.id, true); }} onBlur={() => { setHovered(null); spot(job.id, false); }}>
                  <span className="cs-route__pic">
                    <b aria-hidden>{job.name.trim().charAt(0).toUpperCase() || '?'}</b>
                    <img src={api.thumbUrl(job.id)} alt="" loading="lazy" decoding="async" draggable={false} onError={(event) => { event.currentTarget.style.display = 'none'; }} />
                  </span>
                </button>
              );
            }),
            ...(more > 0 ? [
              <span key={`more-${step}`} className="cs-route__bead is-more" style={style({ '--x': step * 25, '--k': shown.length, '--n': count, '--a': align(step), '--o': order++ })} aria-hidden>
                <span className="cs-route__pic"><b>{more > 99 ? '99+' : `+${more}`}</b></span>
              </span>,
            ] : []),
          ];
        })}
      </div>
      <ol className="cs-route__steps">
        {ROUTE_STEPS.map((name, step) => {
          const here = byStep[step].filter((job) => countedAt(job, step)).length;
          return (
            <li key={name} className={lit(step) ? 'is-lit' : undefined} style={style({ '--x': step * 25, '--s': step })}>
              <span>{name}</span>{here > 0 && <b>{here}</b>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

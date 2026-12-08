// The live cost meter in the build panel: credits spent against the build's budget (what the owner
// pays), the AI engine's own cost next to it, a forecast once pages are done, an amber warning at 80%
// with a link to raise the budget, and which model tier is working now. Moves with every poll.
import { Coins, Cpu, TrendingUp } from 'lucide-react';
import { api, usePoll } from './api';
import { costView, progressCounts } from './panelModel';
import { isHosted, money } from '../hosted/mode';
import type { Job } from './types';

/** The desktop app's Settings, where "Budget per build" lives. The web app uses each build's own
 *  budget instead (src/hosted/BudgetDialog.tsx, opened through onRaiseBudget). */
export function openBudgetSettings(onLeave?: () => void) {
  onLeave?.();
  window.location.hash = '#settings';
}

export function CostMeter({ job, running, budgetStopped = false, onLeave, onRaiseBudget }: { job: Job; running: boolean; /** The budget stopped it: the box above says what to do, this one shows it as used up. */ budgetStopped?: boolean; onLeave?: () => void; /** Web app: opens this build's "Cost and budget" pop-up (else Settings). */ onRaiseBudget?: () => void }) {
  // Pages done feed the forecast; slow poll (the job itself refreshes every 3 s for the money).
  const { data: progress } = usePoll(() => (running ? api.progress(job.id) : Promise.resolve(null)), 10_000, [job.id, running]);
  const counts = progress ? progressCounts(progress) : null;
  const computed = costView(job, counts);
  if (!computed) return null;
  // What is left is not enough for the next step: show the budget as used up, in red, without a second alert.
  const view = budgetStopped ? { ...computed, warn: true, over: true } : computed;
  const pct = Math.round(view.share * 100);
  return (
    <div className={`cm${view.warn ? ' is-warn' : ''}${view.over ? ' is-over' : ''}`} aria-live="polite">
      <div className="cm-top">
        <Coins className="cm-icon" aria-hidden />
        <p className="cm-main">
          Spent <b className="tabular-nums">{money(view.spentUsd)}</b> of <b className="tabular-nums">{money(view.budgetUsd)}</b> <span>credits</span>
        </p>
        {view.model && <span className="cm-model" title="The AI model working on this build right now"><Cpu aria-hidden /> Working now: {view.model}</span>}
      </div>
      <div className="cm-bar" role="progressbar" aria-label="Credits used of this build's budget" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${Math.max(view.spentUsd > 0 ? 2 : 0, pct)}%` }} />
        <span className="cm-bar__warn" style={{ left: '80%' }} aria-hidden />
      </div>
      <div className="cm-lines">
        {view.ai && (
          <span title="What the AI engine itself cost. Credits are this cost with the Manasites fee on top.">
            AI engine cost so far <b className="tabular-nums">{money(view.ai.usd)}</b>{view.ai.capUsd != null ? <> (this run may use up to {money(view.ai.capUsd)})</> : null}
          </span>
        )}
        {view.forecastUsd != null && (
          <span className={view.forecastUsd > view.budgetUsd ? 'cm-over' : ''}><TrendingUp aria-hidden /> At this rate, about <b className="tabular-nums">{money(view.forecastUsd)}</b> of credits for the whole build{view.forecastUsd > view.budgetUsd ? ', more than its budget' : ''}.</span>
        )}
      </div>
      {view.warn && isHosted() && !budgetStopped && (
        <p className="cm-alert">
          {view.over ? 'This build has used its whole budget.' : `This build has used ${pct}% of its budget. When the budget runs out, the build stops and keeps what it built.`}{' '}
          <button type="button" onClick={() => (onRaiseBudget ? onRaiseBudget() : openBudgetSettings(onLeave))}>Raise budget</button>
        </p>
      )}
    </div>
  );
}

// Three build-panel layout proposals for the owner to choose from (dev only; not wired into the app).
//   A · Guided story  — one calm column: a "Now" card with a 5-step tracker, then what was made.
//   B · Split desk    — a left rail (steps, pages, money, match) and one big canvas that changes with the stage.
//   C · Feed          — a sticky three-number strip, then a plain-words feed with action cards in it.
import { Check, ChevronDown, ChevronRight, Coins, Download, Eye, FileCode2, Folder, FolderOpen, MoreHorizontal, Pause, Settings2, Square, ThumbsUp, Wand2 } from 'lucide-react';
import { STEP_NAMES, type LabData } from './fixtures';

export const money = (usd: number) => `$${usd.toFixed(2)}`;
export const SHOT = '/_deliverables/2026-11-29_sonnet-test/before/screens/2026-11-29T0352-check-react-about.png';

// ---------- shared pieces ----------

export function Header({ d, compact = false }: { d: LabData; compact?: boolean }) {
  const running = ['copying', 'checking', 'fixing'].includes(d.state);
  return (
    <header className={`lab-head${compact ? ' is-compact' : ''}`}>
      <div className="lab-head__who">
        <h1>{d.name}</h1>
        <p>{d.from} → {d.to}</p>
      </div>
      <span className={`lab-pill lab-pill--${d.pill.tone}`}>{running && <i className="lab-dot" />}{d.pill.label}</span>
      <div className="lab-head__actions">
        {running && <button type="button" className="lab-btn"><Pause /> Pause</button>}
        {running && <button type="button" className="lab-btn lab-btn--danger"><Square /> Stop</button>}
        <button type="button" className="lab-btn lab-btn--icon" aria-label="More"><MoreHorizontal /></button>
      </div>
    </header>
  );
}

export function Steps({ d, vertical = false }: { d: LabData; vertical?: boolean }) {
  const stopped = d.state === 'stopped';
  return (
    <ol className={`lab-steps${vertical ? ' is-vertical' : ''}`}>
      {STEP_NAMES.map((name, index) => {
        const state = d.state === 'finished' || index < d.step ? 'done' : index === d.step ? (stopped ? 'stopped' : 'now') : 'todo';
        return (
          <li key={name} className={`is-${state}`}>
            <span className="lab-steps__dot">{state === 'done' ? <Check /> : index + 1}</span>
            <span className="lab-steps__name">{name}{state === 'now' && index === 1 && <small>{d.pagesDone} of {d.pagesTotal} pages</small>}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function TimeLine({ d }: { d: LabData }) {
  if (d.leftMin == null) return <p className="lab-time"><b>{d.soFarMin} min</b> in total</p>;
  return <p className="lab-time"><b>About {d.leftMin} min left</b><span>{d.soFarMin} min so far</span></p>;
}

export function Bar({ value, warn = false }: { value: number; warn?: boolean }) {
  return <div className={`lab-bar${warn ? ' is-warn' : ''}`}><i style={{ width: `${Math.round(Math.min(1, value) * 100)}%` }} /></div>;
}

export function MoneyCard({ d, flat = false }: { d: LabData; flat?: boolean }) {
  const share = d.credits / d.budget;
  return (
    <section className={`lab-card lab-money${flat ? ' is-flat' : ''}${share >= 0.8 ? ' is-warn' : ''}`}>
      <p className="lab-label"><Coins /> Cost</p>
      <p className="lab-money__main">Spent <b>{money(d.credits)}</b> of {money(d.budget)} <span>credits</span></p>
      <Bar value={share} warn={share >= 0.8} />
      <p className="lab-small">AI engine cost so far {money(d.ai)} (up to {money(d.aiCap)} for this budget)</p>
      {d.forecast != null && <p className="lab-small">At this rate, about <b>{money(d.forecast)}</b> for the whole build{d.forecast > d.budget ? ', more than its budget' : ''}.</p>}
      {d.model && <p className="lab-small">Working now: {d.model}</p>}
      {share >= 0.8 && d.state !== 'stopped' && <p className="lab-warn">Used {Math.round(share * 100)}% of the budget. <a>Raise budget</a></p>}
    </section>
  );
}

export function Match({ d }: { d: LabData }) {
  if (!d.match) return null;
  const pct = Math.round(d.match.value * 100);
  return (
    <section className="lab-card lab-match">
      <p className="lab-label">Match with your website</p>
      <div className="lab-match__row"><b>{pct}%</b>
        <div className="lab-ruler"><i style={{ width: `${pct}%` }} /><span className="lab-ruler__goal" style={{ left: '92%' }}><em>Goal 92%</em></span></div>
      </div>
      <p className="lab-small">{d.match.caption}</p>
    </section>
  );
}

export function CodeWindow({ d, tall = false }: { d: LabData; tall?: boolean }) {
  return (
    <section className={`lab-code${tall ? ' is-tall' : ''}`}>
      <div className="lab-code__bar"><FileCode2 /> {d.code.file}{d.state === 'copying' && <em>writing</em>}</div>
      <div className="lab-code__main">
        <aside>
          {d.tree.map((group) => (
            <div key={group.dir}>
              <p className="lab-code__dir">{group.open ? <ChevronDown /> : <ChevronRight />}{group.open ? <FolderOpen /> : <Folder />}{group.dir}<small>{group.files.length}</small></p>
              {group.open && group.files.map((file) => <p key={file} className={`lab-code__file${file === d.code.file.split('/')[1] ? ' is-on' : ''}`}>{file}</p>)}
            </div>
          ))}
        </aside>
        <pre>{d.code.lines.map((line, index) => <span key={index}><i>{index + 1}</i>{line}{'\n'}</span>)}</pre>
      </div>
    </section>
  );
}

export function Feed({ d }: { d: LabData }) {
  return (
    <ul className="lab-feed">
      {d.feed.map((entry) => <li key={entry.at + entry.text} className={`is-${entry.tone ?? 'ok'}`}><time>{entry.at}</time><span>{entry.text}</span></li>)}
    </ul>
  );
}

export function Diffs({ d, limit = 5 }: { d: LabData; limit?: number }) {
  if (!d.diffs.length) return null;
  return (
    <section className="lab-card">
      <p className="lab-label">Still different · {d.diffTotal}</p>
      <ul className="lab-diffs">
        {d.diffs.slice(0, limit).map((diff) => (
          <li key={diff.text}>
            <p><b>{diff.page}:</b> {diff.text}</p>
            <div><button type="button"><Eye /> Show me</button><button type="button"><Wand2 /> Fix this</button><button type="button"><ThumbsUp /> It’s fine</button></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Finish({ d }: { d: LabData }) {
  if (d.state === 'finished') {
    return (
      <section className="lab-card lab-finish">
        <p className="lab-finish__title">Your theme is ready</p>
        <p className="lab-small">{d.pagesTotal} pages · {d.sections} sections · {Math.round((d.match?.value ?? 0) * 100)}% match with your website</p>
        <div className="lab-row"><button type="button" className="lab-btn lab-btn--primary"><Download /> Download theme (.zip)</button><button type="button" className="lab-btn"><Download /> Setup pack</button></div>
        <p className="lab-small">In Shopify: Online Store → Themes → Import → Upload zip file. Your current theme stays live until you publish.</p>
      </section>
    );
  }
  if (d.state === 'stopped') {
    return (
      <section className="lab-card lab-stop">
        <p className="lab-finish__title">This build stopped at its budget</p>
        <p className="lab-small">It used {money(d.credits)} of its {money(d.budget)} budget. {d.pagesDone} of {d.pagesTotal} pages are built, and everything built is kept.</p>
        <div className="lab-choices">
          <div><b>Raise the budget and carry on</b><span>About {money(d.forecast! - d.credits)} more finishes the last {d.pagesTotal - d.pagesDone} pages.</span><button type="button" className="lab-btn lab-btn--primary"><Settings2 /> Raise budget</button></div>
          <div><b>Keep what is built</b><span>The build ends here. The theme zip holds the {d.pagesDone} pages built.</span><button type="button" className="lab-btn">Keep what is built</button></div>
        </div>
      </section>
    );
  }
  return null;
}

export function Pages({ d }: { d: LabData }) {
  return (
    <ul className="lab-pages">
      {d.pages.map((page) => {
        const done = page.built >= page.sections;
        return (
          <li key={page.name} className={done ? 'is-done' : page.built ? 'is-now' : ''}>
            <span className="lab-pages__dot">{done ? <Check /> : null}</span>
            <span>{page.name}</span>
            <small>{page.score != null ? `${Math.round(page.score * 100)}%` : done ? `${page.sections} sections` : page.built ? `${page.built} of ${page.sections}` : 'to do'}</small>
          </li>
        );
      })}
    </ul>
  );
}

const tabsFor = (d: LabData) => ['Now', ...(d.match || d.state === 'checking' ? ['Compare'] : []), ...(d.diffs.length ? ['Still different'] : []), 'Live code'];

// ---------- A · Guided story ----------

export function LayoutA({ d }: { d: LabData }) {
  const running = ['copying', 'checking', 'fixing'].includes(d.state);
  return (
    <div className="lab lab--a">
      <Header d={d} />
      <section className="lab-card lab-now">
        <Steps d={d} />
        <p className="lab-now__text">{d.now}</p>
        {d.check && <p className="lab-check">{d.check}</p>}
        {running && <><Bar value={d.state === 'copying' ? d.pagesDone / d.pagesTotal : d.state === 'checking' ? 9 / 16 : 0.4} /><TimeLine d={d} /></>}
      </section>
      <Finish d={d} />
      <div className="lab-grid-2">
        <Match d={d} />
        <MoneyCard d={d} />
      </div>
      <nav className="lab-tabs">{tabsFor(d).map((tab, index) => <span key={tab} className={index === 0 ? 'is-on' : ''}>{tab}</span>)}</nav>
      <div className="lab-grid-2 lab-grid-2--wide">
        {d.state === 'fixing' || d.state === 'finished' ? <Diffs d={d} /> : <CodeWindow d={d} />}
        <section className="lab-card"><p className="lab-label">What happened</p><Feed d={d} /></section>
      </div>
    </div>
  );
}

// ---------- B · Split desk ----------

export function LayoutB({ d }: { d: LabData }) {
  return (
    <div className="lab lab--b">
      <Header d={d} compact />
      <div className="lab-split">
        <aside className="lab-rail">
          <Steps d={d} vertical />
          <section className="lab-card is-flat"><p className="lab-label">Pages · {d.pagesDone} of {d.pagesTotal}</p><Pages d={d} /></section>
          <MoneyCard d={d} flat />
        </aside>
        <main className="lab-canvas">
          <div className="lab-canvas__head">
            <p className="lab-now__text">{d.now}</p>
            {d.leftMin != null && <TimeLine d={d} />}
          </div>
          {d.check && <p className="lab-check">{d.check}</p>}
          <Match d={d} />
          <Finish d={d} />
          {d.state === 'copying' && <CodeWindow d={d} tall />}
          {(d.state === 'checking' || d.state === 'fixing') && (
            <section className="lab-compare">
              <div><p className="lab-label">Your website · About</p><img src={SHOT} alt="Your website, About page" /></div>
              <div><p className="lab-label">The theme · About</p><img src={SHOT} alt="The theme, About page" /></div>
            </section>
          )}
          {(d.state === 'fixing' || d.state === 'finished') && <Diffs d={d} limit={3} />}
        </main>
      </div>
    </div>
  );
}

// ---------- C · Feed ----------

export function LayoutC({ d }: { d: LabData }) {
  const share = d.credits / d.budget;
  return (
    <div className="lab lab--c">
      <Header d={d} />
      <div className="lab-strip">
        <div><small>Time</small><b>{d.leftMin != null ? `~${d.leftMin} min left` : `${d.soFarMin} min`}</b><span>{d.leftMin != null ? `${d.soFarMin} min so far` : 'in total'}</span></div>
        <div className={share >= 0.8 ? 'is-warn' : ''}><small>Spent</small><b>{money(d.credits)}</b><span>of {money(d.budget)} credits</span></div>
        <div><small>Match</small><b>{d.match ? `${Math.round(d.match.value * 100)}%` : '—'}</b><span>{d.match ? 'goal 92%' : 'after the first check'}</span></div>
        <div><small>Pages</small><b>{d.pagesDone} of {d.pagesTotal}</b><span>{d.sections} sections</span></div>
      </div>
      <div className="lab-c-body">
        {d.state !== 'finished' && d.state !== 'stopped' && <section className="lab-bubble is-now">
          <p className="lab-label">Now</p>
          <p className="lab-now__text">{d.now}</p>
          {d.check && <p className="lab-check">{d.check}</p>}
          {d.state === 'copying' && <CodeWindow d={d} />}
          {d.state === 'checking' && <div className="lab-compare is-small"><img src={SHOT} alt="Your website" /><img src={SHOT} alt="The theme" /></div>}
        </section>}
        {(d.state === 'finished' || d.state === 'stopped') && <Finish d={d} />}
        {d.state === 'fixing' && <Diffs d={d} limit={3} />}
        {d.feed.map((entry) => (
          <section key={entry.at + entry.text} className={`lab-bubble is-${entry.tone ?? 'ok'}`}><time>{entry.at}</time><p>{entry.text}</p></section>
        ))}
      </div>
    </div>
  );
}

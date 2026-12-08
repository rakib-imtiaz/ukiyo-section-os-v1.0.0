// The welcome card on Builds for a new account (free web plan, never bought credits): how much free
// credit it has, the three steps to a first theme, and how to get more credit: by card in Settings →
// Credits (canBuy), or by asking support while card payments are off. The data comes from
// GET /api/hosted/welcome; "Hide" is remembered per account in this browser.
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { hostedApi, type WelcomeInfo } from './api';
import { money } from './mode';
import './signup.css';

const hiddenKey = (accountId: string) => `manasites-welcome-hidden:${accountId}`;

export function WelcomeCard({ accountId }: { accountId: string }) {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(hiddenKey(accountId)) === '1'; } catch { return false; } });
  const [info, setInfo] = useState<WelcomeInfo | null>(null);
  useEffect(() => {
    if (hidden) return undefined;
    let live = true;
    hostedApi.welcome().then((answer) => { if (live) setInfo(answer); }).catch(() => { /* no card */ });
    return () => { live = false; };
  }, [hidden, accountId]);
  if (hidden || !info?.show) return null;

  const hide = () => {
    setHidden(true);
    try { localStorage.setItem(hiddenKey(accountId), '1'); } catch { /* hidden for this visit */ }
  };
  const free = info.availableUsd > 0;

  return (
    <section className="wc" aria-labelledby="wc-title">
      <button type="button" className="wc__close" onClick={hide} aria-label="Hide this card" title="Hide"><X size={16} /></button>
      <div className="wc__head">
        <h3 id="wc-title">Welcome to Manasites</h3>
        <p>{free
          ? <>You have <b>{money(info.availableUsd)}</b> of free credit to try a build. A build never uses more than your free credit.</>
          : <>You have no free credit right now. {info.canBuy ? 'Add credits (below)' : 'Ask for more credit (below)'} to start a build.</>}</p>
      </div>
      <ol className="wc__steps">
        <li className="wc__step"><b>Start a build</b><span>Give Manasites your website link on <a href="#new">New build</a>. The AI engine rebuilds it as a Shopify theme.</span></li>
        <li className="wc__step"><b>Choose how you get it</b><span>Download the theme as a zip (no store needed), or connect your store on <a href="#store">Stores</a> and Manasites builds it there.</span></li>
        <li className="wc__step"><b>Review the theme</b><span>Check each page against your website. Your current theme stays live until you publish the new one.</span></li>
      </ol>
      <div className="wc__buy">
        <h4>Buying more credit</h4>
        {info.canBuy
          ? <p>Pay by card in <a href="#settings">Settings → Credits</a>, or press the credits button at the top. A build only uses what it needs.</p>
          : <p>Card payments are coming soon. {info.supportEmail
            ? <>Ask us for more credit: <a href={`mailto:${info.supportEmail}?subject=${encodeURIComponent('More Manasites credit')}`}>{info.supportEmail}</a></>
            : <>Until then, Manasites support adds credit for you on request.</>}</p>}
      </div>
    </section>
  );
}

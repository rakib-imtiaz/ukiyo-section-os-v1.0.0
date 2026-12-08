// Sign-in emails. Production sends through Resend's HTTP API; without RESEND_API_KEY (dev) the
// message is printed to the console instead, so a local Cloud needs no mail account.
import type { CloudConfig } from './config';
import type { CloudLog } from './context';

export interface MailMessage { to: string; subject: string; text: string; html: string; }
export interface Mailer { send(message: MailMessage): Promise<void>; }

export function createMailer(config: CloudConfig, log: CloudLog): Mailer {
  if (!config.mail.resendApiKey) {
    return {
      async send(message) {
        console.log(`\n[cloud] (dev mail — RESEND_API_KEY not set) to ${message.to}: ${message.subject}\n${message.text}\n`);
      },
    };
  }
  return {
    async send(message) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.mail.resendApiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: config.mail.from, to: [message.to], subject: message.subject, text: message.text, html: message.html }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        // Resend's error body names the problem (bad key, unverified domain); it never contains the code.
        const detail = (await response.text().catch(() => '')).slice(0, 300);
        log.error('mail send failed', { status: response.status, detail });
        throw new Error(`Resend returned ${response.status}`);
      }
    },
  };
}

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function layout(heading: string, body: string, footer = "If you didn't ask for this, you can ignore this email.") {
  return `<!doctype html><html><body style="margin:0;background:#f4f6fb;font:15px/1.5 -apple-system,'Segoe UI',sans-serif;color:#0f1b3d">
<div style="max-width:440px;margin:32px auto;background:#fff;border:1px solid #dfe5f0;border-radius:16px;padding:28px">
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td style="padding-right:10px"><img src="https://manasites.com/img/brand/icon-192.png" width="32" height="32" alt="" style="display:block;border-radius:8px"></td><td style="font:600 20px/1 -apple-system,'Segoe UI',sans-serif;letter-spacing:-0.03em;color:#191B24">manasites<span style="color:#4055E8">.</span></td></tr></table>
<h1 style="margin:0 0 12px;font-size:20px">${escapeHtml(heading)}</h1>${body}
<p style="margin:20px 0 0;color:#6b7690;font-size:13px">${escapeHtml(footer)}</p>
</div></body></html>`;
}

export function loginCodeEmail(to: string, code: string): MailMessage {
  return {
    to,
    subject: `${code} is your Manasites sign-in code`,
    text: `Your Manasites sign-in code is ${code}\n\nEnter it in the Manasites app within 10 minutes.\n\nIf you didn't ask for this, you can ignore this email.`,
    html: layout('Your Manasites sign-in code', `<p style="margin:0 0 8px">Enter this code in the Manasites app:</p>
<p style="margin:0 0 8px;font:600 30px/1.2 ui-monospace,Menlo,monospace;letter-spacing:6px">${escapeHtml(code)}</p>
<p style="margin:0;color:#6b7690">It works for 10 minutes.</p>`),
  };
}

/**
 * Sent once when a credit top-up is applied (billing/stripe.ts applyTopup, after the ledger write
 * commits): the amount, and on a durable medium the buyer's "start now" request and the refund rule
 * (decision 11 of the credit top-up plan; the wording waits for a lawyer: docs/launch-setup/10-credit-terms-draft.md).
 * A test-mode top-up (payment pilot) says so in the subject and the first line.
 */
export function topupReceiptEmail(to: string, creditsUsd: number, test = false): MailMessage {
  const amount = `$${creditsUsd.toFixed(2)}`;
  const lines = [
    ...(test ? ['Test mode: no real money was taken. These are test credits for the payment pilot.'] : []),
    `${amount} of credits are on your Manasites account now. Builds use them for AI engine work.`,
    "You asked us to make these credits usable straight away. Credits have no cash value, can't be transferred and don't expire.",
    'Within 14 days of buying, you can ask for a refund of the credits you have not used. Credits already used for builds are not refunded. To ask, contact Manasites support.',
  ];
  const footer = "If you didn't buy these credits, contact Manasites support.";
  return {
    to,
    subject: `${test ? '[Test] ' : ''}${amount} of credits added to your Manasites account`,
    text: `${lines.join('\n\n')}\n\n${footer}`,
    html: layout('Credits added', lines.map((line) => `<p style="margin:0 0 10px">${escapeHtml(line)}</p>`).join(''), footer),
  };
}

const paragraphs = (lines: string[]) => lines.map((line) => `<p style="margin:0 0 10px">${escapeHtml(line)}</p>`).join('');

/**
 * Sent once when an auto-recharge payment adds credits (billing/auto-recharge.ts). The wording waits
 * for a lawyer (docs/launch-setup/10-credit-terms-draft.md). `test`: a Stripe test-mode payment.
 */
export function autoRechargeReceiptEmail(to: string, creditsUsd: number, test = false): MailMessage {
  const amount = `$${creditsUsd.toFixed(2)}`;
  const lines = [
    `${test ? 'Test mode: no real money was taken. ' : ''}Your free credits fell below your low mark, so we charged your saved card ${amount} and added ${amount} of credits to your Manasites account.`,
    "Credits have no cash value, can't be transferred and don't expire. Within 14 days of a payment, you can ask for a refund of the credits from it that you have not used.",
    'To change the amounts or turn auto-recharge off, open Settings → Credits in the Manasites web app.',
  ];
  const footer = "If you didn't turn on auto-recharge, contact Manasites support.";
  return { to, subject: `${test ? '[Test] ' : ''}Auto-recharge: ${amount} of credits added`, text: `${lines.join('\n\n')}\n\n${footer}`, html: layout('Credits added by auto-recharge', paragraphs(lines), footer) };
}

/** Sent once when an auto-recharge payment fails: auto-recharge is off now (billing/auto-recharge.ts). */
export function autoRechargeFailedEmail(to: string, amountUsd: number, needsConfirm: boolean): MailMessage {
  const amount = `$${amountUsd.toFixed(2)}`;
  const lines = [
    needsConfirm
      ? `We tried to charge your saved card ${amount} for credits (auto-recharge), but your bank asked you to confirm the payment. We did not take any money.`
      : `We tried to charge your saved card ${amount} for credits (auto-recharge), but the payment did not go through. We did not take any money.`,
    'Auto-recharge is off now. Builds that run go on with the credits you have.',
    'To add credits, open Settings → Credits in the Manasites web app and press Add credits. You can turn auto-recharge on again there.',
  ];
  return { to, subject: 'Auto-recharge is off: a card payment did not go through', text: lines.join('\n\n'), html: layout('Auto-recharge is off', paragraphs(lines), 'If you have questions, contact Manasites support.') };
}

/**
 * The go-live note to a pilot (billing/test-cleanup.ts, D3). Drafted by the dry run; sent only when the
 * admin runs the clean-up with sendEmails.
 */
export function pilotCleanupEmail(to: string, change: { creditsRemovedUsd: number; planEnded: string | null; autoRechargeOff: boolean }): MailMessage {
  const lines = [
    'Thank you for testing payments in Manasites. The test is over, and card payments now take real money.',
    ...(change.creditsRemovedUsd > 0 ? [`We removed the test credits that were left on your account ($${change.creditsRemovedUsd.toFixed(2)}). Credits you got in other ways stay.`] : []),
    ...(change.planEnded ? [`The test plan you bought (${change.planEnded}) has ended. No real money was taken for it.`] : []),
    ...(change.autoRechargeOff ? ['Auto-recharge is off, and the test card is no longer saved.'] : []),
    'Your account and your builds stay as they are. To keep building, add credits in Settings → Credits.',
  ];
  return { to, subject: 'Manasites: the payment test is over', text: lines.join('\n\n'), html: layout('The payment test is over', paragraphs(lines), 'If you have questions, contact Manasites support.') };
}

/** Sent instead of a code when the account exists but its plan isn't active. */
export function inactiveAccountEmail(to: string): MailMessage {
  return {
    to,
    subject: 'Your Manasites plan is not active',
    text: 'Someone (hopefully you) tried to sign in to Manasites with this email, but the plan on this account is not active.\n\nRenew your plan to keep using Manasites, or contact whoever sold you Manasites.',
    html: layout('Your Manasites plan is not active', '<p style="margin:0">Someone (hopefully you) tried to sign in to Manasites with this email, but the plan on this account is not active. Renew your plan to keep using Manasites, or contact whoever sold you Manasites.</p>'),
  };
}

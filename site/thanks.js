// Thanks page: confirms the Stripe checkout with the Manasites Cloud and says what the buyer got and
// how to sign in. The Cloud reads the payment back from Stripe; this page only shows its answer.
(() => {
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
  const apiUrl = (local ? 'http://127.0.0.1:8800' : document.documentElement.dataset.apiUrl || '').replace(/\/+$/, '');
  const sessionId = new URLSearchParams(location.search).get('session_id') || '';
  const $ = (name) => document.querySelector(`[data-${name}]`);
  const PLAN_NAMES = { desktop_solo: 'Manasites Desktop Solo', desktop_studio: 'Manasites Desktop Studio' };
  const money = (usd) => `$${Number(usd).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  const date = (value) => new Date(value).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });

  function show({ state, tone = 'soon', title, lead, steps = [], primary = true }) {
    const tag = $('state');
    tag.textContent = state;
    tag.className = `tag tag--${tone}`;
    $('title').textContent = title;
    $('lead').textContent = lead;
    const list = $('steps');
    list.replaceChildren(...steps.map((text) => Object.assign(document.createElement('li'), { textContent: text })));
    list.hidden = steps.length === 0;
    $('primary').hidden = !primary;
  }

  function paid(answer) {
    if (!answer.applied) {
      return show({ state: 'Paid', tone: 'live', title: 'Payment received', lead: "We couldn't match this payment to a plan automatically. Our team will set up your account by hand. You don't need to pay again.", primary: false });
    }
    if (answer.held) {
      return show({ state: 'Paid', tone: 'live', title: 'Payment received', lead: `The account for ${answer.email} already has a Manasites plan, so our team checks this purchase before it changes the account. You don't need to pay again.`, primary: false });
    }
    if (answer.kind === 'credits') {
      return show({
        state: 'Paid', tone: 'live', title: 'Payment received',
        lead: `${money(answer.creditsUsd)} of build credits are on the Manasites account for ${answer.email}.`,
        steps: ['Sign in to Manasites with that email address.', 'Enter the sign-in code we email you.', 'Start a build. It uses only the credits it needs; the rest stays in your balance.'],
      });
    }
    const item = answer.item || {};
    const name = PLAN_NAMES[item.plan] || 'Your Manasites Desktop plan';
    // One user = one computer signed in at a time (the Cloud's seat count).
    const computers = item.seats === 1 ? '1 user' : `up to ${item.seats} users`;
    const until = answer.kind === 'license' && answer.expiresAt ? ` until ${date(answer.expiresAt)}` : '';
    return show({
      state: 'Paid', tone: 'live', title: 'Payment received',
      lead: `${name} is active${until} for ${answer.email}, on ${computers}.`,
      steps: ['Open the Manasites desktop app.', 'Sign in with that email address.', 'Enter the sign-in code we email you.'],
      primary: false,
    });
  }

  let tries = 0;
  async function check() {
    if (!/^cs_(test|live)_[A-Za-z0-9_]+$/.test(sessionId) || !apiUrl) {
      return show({ state: 'No order', title: 'No order on this link', lead: 'This page shows the result of a card checkout. To buy a plan or credits, go back to the pricing section.', primary: false });
    }
    tries += 1;
    let response;
    let answer = {};
    try {
      response = await fetch(`${apiUrl}/v1/billing/confirm`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId }) });
      answer = await response.json().catch(() => ({}));
    } catch { response = null; }
    if (response?.ok && answer.status === 'paid') return paid(answer);
    if (response?.ok && answer.status === 'expired') {
      return show({ state: 'Expired', title: 'This checkout expired', lead: 'No payment was taken. Go back to the pricing section to start again.', primary: false });
    }
    if (response?.ok && answer.status === 'pending') {
      if (tries < 8) {
        show({ state: 'Waiting', title: 'Waiting for your bank', lead: 'Your payment is still being confirmed. This page checks again on its own.', primary: false });
        setTimeout(check, 4000);
        return;
      }
      return show({ state: 'Waiting', title: 'Still waiting for your bank', lead: 'Some payment methods take a few minutes or longer. Reload this page later to see the result.', primary: false });
    }
    if (response?.status === 409 && answer.code === 'TEST_MODE') {
      return show({ state: 'Test', title: 'This was a test payment', lead: "Test payments don't change accounts on this site.", primary: false });
    }
    if (response?.status === 404) {
      return show({ state: 'No order', title: "We couldn't find this order", lead: 'Check that you opened the full link from the checkout page.', primary: false });
    }
    return show({ state: 'Order', title: "We couldn't check the payment just now", lead: 'If the payment went through, your account is set up as soon as Stripe tells us. Reload this page in a minute to check.', primary: false });
  }

  show({ state: 'Checking', title: 'Checking your payment…', lead: 'This takes a few seconds.', primary: false });
  check();
})();

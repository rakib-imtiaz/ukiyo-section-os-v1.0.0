// Sets up the Manasites desktop plans in Stripe TEST mode, and prints the STRIPE_CATALOG to use.
//
//   node --env-file="%USERPROFILE%\.vibeport\secrets.env" scripts/stripe/setup-test-catalog.mjs           dry run
//   node --env-file="%USERPROFILE%\.vibeport\secrets.env" scripts/stripe/setup-test-catalog.mjs --apply   make the changes
//
// - Reads STRIPE_SECRET_KEY from the environment and never prints it. Refuses anything but a test key.
// - Idempotent: products are found by metadata `manasites_plan` (or their old "Vibeport Desktop …" name and
//   renamed), prices by lookup key (`manasites_<plan>_<monthly|yearly>`; an existing price with the same
//   amount and interval is adopted instead of making a new one).
// - Sets the card statement text to MANASITES on each product (the account's own name is Ukiyo Productions).
// - Writes the catalog to _qa/stripe/catalog.test.json (price ids are not secret).
import { mkdirSync, writeFileSync } from 'node:fs';

const key = (process.env.STRIPE_SECRET_KEY || '').trim();
if (!key) { console.error('STRIPE_SECRET_KEY is not set (add it to %USERPROFILE%\\.vibeport\\secrets.env).'); process.exit(1); }
if (!/^(sk|rk)_test_/.test(key)) { console.error('Refused: this script only works with a TEST key (sk_test_… or rk_test_…).'); process.exit(1); }
const apply = process.argv.includes('--apply');

const PLANS = [
  { id: 'solo', name: 'Manasites Desktop Solo', old: 'Vibeport Desktop Solo', plan: 'desktop_solo', seats: 1, monthly: 7900, yearly: 75600 },
  { id: 'studio', name: 'Manasites Desktop Studio', old: 'Vibeport Desktop Studio', plan: 'desktop_studio', seats: 3, monthly: 19900, yearly: 190800 },
  { id: 'agency', name: 'Manasites Desktop Agency', old: 'Vibeport Desktop Agency', plan: 'desktop_agency', seats: 10, monthly: 49900, yearly: 478800 },
];

async function stripe(method, path, form) {
  const body = form ? new URLSearchParams(form).toString() : undefined;
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Stripe-Version': '2024-06-20', ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body,
  });
  const json = await response.json();
  if (!response.ok) throw new Error(`${method} ${path}: ${json.error?.message || response.status}`);
  return json;
}
const list = async (path) => {
  const out = []; let after = '';
  for (;;) {
    const page = await stripe('GET', `${path}${path.includes('?') ? '&' : '?'}limit=100${after ? `&starting_after=${after}` : ''}`);
    out.push(...page.data);
    if (!page.has_more) return out;
    after = page.data.at(-1).id;
  }
};

const account = await stripe('GET', 'account');
console.log(`Stripe account: ${account.settings?.dashboard?.display_name || account.business_profile?.name || account.id} (test mode)`);
console.log(apply ? 'Applying changes.\n' : 'Dry run: nothing is changed. Add --apply to make the changes.\n');

const products = await list('products?active=true');
const catalog = {};
for (const p of PLANS) {
  let product = products.find((x) => x.metadata?.manasites_plan === p.id) || products.find((x) => x.name === p.old) || products.find((x) => x.name === p.name);
  const want = { name: p.name, statement_descriptor: 'MANASITES', 'metadata[manasites_plan]': p.id };
  if (!product) {
    console.log(`+ product ${p.name}`);
    if (apply) product = await stripe('POST', 'products', want);
  } else if (product.name !== p.name || product.statement_descriptor !== 'MANASITES' || product.metadata?.manasites_plan !== p.id) {
    console.log(`~ product ${product.name} → ${p.name} (statement MANASITES)`);
    if (apply) product = await stripe('POST', `products/${product.id}`, want);
  } else console.log(`= product ${p.name}`);

  for (const [interval, amount] of [['month', p.monthly], ['year', p.yearly]]) {
    const lookup = `manasites_${p.id}_${interval === 'month' ? 'monthly' : 'yearly'}`;
    const catalogKey = `${p.id}-${interval === 'month' ? 'monthly' : 'yearly'}`;
    let price = (await stripe('GET', `prices?active=true&lookup_keys[]=${lookup}`)).data[0];
    if (price && (price.unit_amount !== amount || price.recurring?.interval !== interval)) {
      console.log(`! ${lookup} exists with a different amount; a new price takes the lookup key`);
      price = null;
    }
    if (!price && product) {
      const existing = (await list(`prices?active=true&product=${product.id}`)).find((x) => x.unit_amount === amount && x.currency === 'usd' && x.recurring?.interval === interval);
      if (existing) {
        console.log(`~ adopt ${existing.id} as ${lookup}`);
        if (apply) price = await stripe('POST', `prices/${existing.id}`, { lookup_key: lookup, transfer_lookup_key: 'true' });
        else price = existing;
      }
    }
    if (!price) {
      console.log(`+ price ${lookup} $${(amount / 100).toFixed(2)}/${interval}`);
      if (apply && product) price = await stripe('POST', 'prices', { product: product.id, currency: 'usd', unit_amount: String(amount), 'recurring[interval]': interval, lookup_key: lookup, transfer_lookup_key: 'true', nickname: `${p.name} ${interval === 'month' ? 'monthly' : 'yearly'}` });
    } else console.log(`= price ${lookup} ${price.id}`);
    if (price) catalog[catalogKey] = { price: price.id, plan: p.plan, seats: p.seats };
  }
}

console.log('\nSTRIPE_CATALOG (test mode):');
console.log(JSON.stringify(catalog));
if (apply) {
  mkdirSync('_qa/stripe', { recursive: true });
  writeFileSync('_qa/stripe/catalog.test.json', `${JSON.stringify(catalog, null, 2)}\n`);
  console.log('\nSaved to _qa/stripe/catalog.test.json');
}

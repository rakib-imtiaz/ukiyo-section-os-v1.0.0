// The purchases table: on the Purchases page (both roles) and a customer's Purchases tab (super
// admin). The customer's name links to their page only for the super admin (console.tsx).
import { CustomerName } from './console';
import { TableScroll, centsText, dateTimeText } from './parts';
import { field, planLabel, type Purchase } from './staff-api';
import { KIND_WORD, METHOD_WORD, PurchaseStatus, SOURCE_WORD } from './staff-words';

export function PurchaseRows({ rows, showCustomer }: { rows: Purchase[]; showCustomer?: boolean }) {
  return (
    <TableScroll>
      <table className="adm-table">
        <thead><tr><th>When</th>{showCustomer && <th>Customer</th>}<th>What</th><th className="is-num">Amount</th><th>How</th><th>Status</th><th>Stripe</th></tr></thead>
        <tbody>{rows.map((row) => {
          const session = row.stripe?.sessionId ?? field<string>(row, 'stripeSessionId'); const invoice = row.stripe?.invoiceId ?? field<string>(row, 'stripeInvoiceId'); const intent = row.stripe?.paymentIntentId ?? field<string>(row, 'stripePaymentIntentId');
          const live = Boolean(field(row, 'livemode'));
          const stripeHref = row.stripeUrl ? row.stripeUrl : intent ? `https://dashboard.stripe.com/${live ? '' : 'test/'}payments/${intent}` : invoice ? `https://dashboard.stripe.com/${live ? '' : 'test/'}invoices/${invoice}` : session ? `https://dashboard.stripe.com/${live ? '' : 'test/'}checkout/sessions/${session}` : null;
          const accountId = field<string>(row, 'accountId');
          const amount = field<number>(row, 'amountCents') ?? null;
          return (
            <tr key={row.id}>
              <td className="is-nowrap adm-num" title={String(row.at ?? '')}>{dateTimeText(row.at)}</td>
              {showCustomer && <td className="is-name">{accountId ? <CustomerName id={accountId}>{row.email || accountId}</CustomerName> : row.email ?? '—'}</td>}
              <td className="is-name">{row.item || planLabel(row.plan)}<span className="is-sub">{KIND_WORD[row.kind] ?? row.kind}{row.note ? ` · ${row.note}` : ''}</span></td>
              <td className="is-num" style={amount != null && amount < 0 ? { color: 'var(--mm-red)' } : undefined}>{centsText(amount, row.currency ?? 'usd')}</td>
              <td className="is-nowrap">{METHOD_WORD[row.method ?? ''] ?? row.method ?? '—'}<span className="is-sub">{SOURCE_WORD[row.source] ?? row.source}</span></td>
              <td><PurchaseStatus status={row.status} /></td>
              <td className="is-nowrap">{stripeHref ? <a className="adm-link" href={stripeHref} target="_blank" rel="noreferrer">Open</a> : <span className="adm-muted">—</span>}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </TableScroll>
  );
}

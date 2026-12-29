import { formatDate, formatMoney } from '@/lib/format';
import { readable } from '@/lib/labels';
import type { Records } from '@/lib/types';

/** What the company has on file, one line per record. */
export function RecordsView({ records }: { records: Records }) {
  const { customer, subscriptions, orders, invoices, payments } = records;
  const rows = [
    ...(customer
      ? [
          {
            id: customer.id,
            kind: 'Account',
            text: `${customer.name}, ${readable(customer.status).toLowerCase()}${customer.canManageBilling ? '' : ', may not manage billing'}`,
          },
        ]
      : []),
    ...subscriptions.map(({ id, plan, status, autoRenew, usage }) => ({
      id,
      kind: 'Subscription',
      text: `${plan}, ${readable(status).toLowerCase()}, renewal ${autoRenew ? 'on' : 'off'}${
        usage.quota === null ? '' : `, ${usage.count} of ${usage.quota} requests used`
      }`,
    })),
    ...payments.flatMap((payment) => [
      {
        id: payment.id,
        kind: 'Payment',
        text: `${formatMoney(payment)}, ${readable(payment.status).toLowerCase()}${
          payment.declineReason ? ` (${readable(payment.declineReason).toLowerCase()})` : ''
        }, ${formatDate(payment.createdAt)}`,
      },
      ...payment.refunds.map((refund) => ({
        id: refund.id,
        kind: 'Refund',
        text: `${formatMoney(refund)}, ${readable(refund.status).toLowerCase()}, requested ${formatDate(refund.requestedAt)}`,
      })),
    ]),
    ...orders.map(({ id, productName, status, total, deliveredAt }) => ({
      id,
      kind: 'Order',
      text: `${productName}, ${formatMoney(total)}, ${readable(status).toLowerCase()}${
        deliveredAt ? ` on ${formatDate(deliveredAt)}` : ''
      }`,
    })),
    ...invoices.map(({ id, billed, expected }) => ({
      id,
      kind: 'Invoice',
      text: `billed ${formatMoney(billed)}, agreed price ${formatMoney(expected)}`,
    })),
  ];
  return (
    <dl className="divide-y divide-line text-sm">
      {rows.map(({ id, kind, text }) => (
        <div key={id} className="grid gap-x-4 py-2 sm:grid-cols-[7rem_1fr]">
          <dt className="text-muted">{kind}</dt>
          <dd>
            {text} <code className="text-xs text-muted">{id}</code>
          </dd>
        </div>
      ))}
    </dl>
  );
}

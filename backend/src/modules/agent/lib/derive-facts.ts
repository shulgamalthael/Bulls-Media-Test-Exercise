import { formatDate, formatMoney } from '../../../common/types/format-money';
import type { Evidence, Fact } from '../types';

/** Restates verified records as facts, each tied to the record and tool it came from. */
export function deriveFacts(evidence: Evidence): Fact[] {
  const facts: Fact[] = [];
  const add = (source: string, code: string, recordId: string | null, statement: string): void => {
    facts.push({ source, code, recordId, statement });
  };

  const { account } = evidence;
  if (account) {
    add(
      'customer_lookup',
      `ACCOUNT_${account.status}`,
      account.id,
      `The account is ${account.status.toLowerCase()}.`,
    );
  }
  for (const item of evidence.subscriptions ?? []) {
    add(
      'subscription_lookup',
      `SUBSCRIPTION_${item.status}`,
      item.id,
      `The ${item.plan} subscription is ${item.status.toLowerCase()}.`,
    );
    if (item.accessBlocks.includes('QUOTA_EXCEEDED')) {
      add(
        'subscription_lookup',
        'QUOTA_EXCEEDED',
        item.id,
        `The usage quota is used up (${item.usage.count} of ${item.usage.quota ?? 0}).`,
      );
    }
    if (!item.autoRenew) {
      add('subscription_lookup', 'AUTO_RENEW_OFF', item.id, 'Automatic renewal is off.');
    }
  }
  for (const item of evidence.payments ?? []) {
    const reason = item.declineReason === null ? '' : ` (${readable(item.declineReason)})`;
    add(
      'payment_lookup',
      `PAYMENT_${item.status}`,
      item.id,
      `The payment of ${formatMoney(item)} on ${formatDate(item.createdAt)} is ${readable(item.status)}${reason}.`,
    );
    for (const refund of item.refunds) {
      add(
        'payment_lookup',
        `REFUND_${refund.status}`,
        refund.id,
        `The refund of ${formatMoney(refund)} is ${readable(refund.status)}.`,
      );
    }
  }
  for (const item of evidence.invoices ?? []) {
    const wrong = item.discrepancyMinor !== 0;
    add(
      'payment_lookup',
      wrong ? 'INVOICE_DISCREPANCY' : 'INVOICE_CORRECT',
      item.id,
      `${formatMoney(item.billed)} was billed and ${formatMoney(item.expected)} was agreed.`,
    );
  }
  for (const item of evidence.duplicateCharges ?? []) {
    add(
      'payment_lookup',
      'DUPLICATE_CHARGE',
      item.invoiceId,
      `The invoice was paid ${item.paymentIds.length} times.`,
    );
  }
  for (const item of evidence.orders ?? []) {
    const when = item.deliveredAt ? ` on ${formatDate(item.deliveredAt)}` : '';
    add(
      'order_lookup',
      `ORDER_${item.status}`,
      item.id,
      `The order "${item.productName}" is ${readable(item.status)}${when}.`,
    );
    const { refund } = item;
    add(
      'order_lookup',
      refund.eligible ? 'REFUND_POSSIBLE' : `REFUND_BLOCKED_${refund.reason}`,
      item.id,
      refund.eligible
        ? `The order can be refunded until ${formatDate(refund.deadline)}.`
        : `The order cannot be refunded: ${readable(refund.reason)}.`,
    );
  }
  for (const id of evidence.notFound ?? []) {
    add(
      id.startsWith('ord_') ? 'order_lookup' : 'payment_lookup',
      'RECORD_NOT_FOUND',
      id,
      `No record ${id} exists for this customer.`,
    );
  }
  return facts;
}

export const readable = (code: string): string => code.toLowerCase().replaceAll('_', ' ');

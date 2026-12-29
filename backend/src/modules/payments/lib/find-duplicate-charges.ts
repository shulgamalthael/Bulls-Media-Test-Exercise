import type { DuplicateCharge, PaymentView } from '../types';

/** An invoice should be paid once, so two successful payments of one invoice are a duplicate. */
export function findDuplicateCharges(payments: readonly PaymentView[]): DuplicateCharge[] {
  const byInvoice = new Map<string, PaymentView[]>();
  for (const payment of payments) {
    if (payment.status !== 'SUCCEEDED' || payment.invoiceId === null) continue;
    byInvoice.set(payment.invoiceId, [...(byInvoice.get(payment.invoiceId) ?? []), payment]);
  }
  return [...byInvoice]
    .filter(([, paid]) => paid.length > 1)
    .map(([invoiceId, paid]) => ({
      invoiceId,
      paymentIds: paid
        .toSorted((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map(({ id }) => id),
    }));
}

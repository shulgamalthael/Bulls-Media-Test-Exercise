import type { OrderView } from '../../orders/types';
import type { PaymentView } from '../../payments/types';
import type { HistoryEvent } from '../types';

/** Merges a customer's orders, payments and refunds into one timeline, newest first. */
export function buildHistory(
  orders: readonly OrderView[],
  payments: readonly PaymentView[],
): HistoryEvent[] {
  const events: HistoryEvent[] = [];
  const add = (type: HistoryEvent['type'], recordId: string, at: Date | null): void => {
    if (at) events.push({ at, type, recordId });
  };
  for (const order of orders) {
    add('ORDER_PLACED', order.id, order.placedAt);
    add('ORDER_DELIVERED', order.id, order.deliveredAt);
  }
  for (const payment of payments) {
    add(`PAYMENT_${payment.status}`, payment.id, payment.createdAt);
    for (const refund of payment.refunds) {
      add('REFUND_REQUESTED', refund.id, refund.requestedAt);
      add('REFUND_COMPLETED', refund.id, refund.completedAt);
    }
  }
  return events.sort((a, b) => b.at.getTime() - a.at.getTime());
}

import type { PaymentView } from '../../payments/types';
import type { OrderView, RefundEligibility } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whether policy allows a refund. It never means that a refund may be issued without approval. */
export function refundEligibility(
  order: Pick<OrderView, 'status' | 'deliveredAt'>,
  payments: readonly PaymentView[],
  asOf: Date,
  windowDays: number,
): RefundEligibility {
  const refunds = payments.flatMap((payment) => payment.refunds);
  // Checked first: "already refunded" is the useful answer whatever state the order is in.
  if (refunds.some(({ status }) => status === 'COMPLETED')) {
    return { eligible: false, reason: 'ALREADY_REFUNDED' };
  }
  if (refunds.some(({ status }) => status === 'PENDING')) {
    return { eligible: false, reason: 'REFUND_PENDING' };
  }
  if (order.status === 'CANCELLED') return { eligible: false, reason: 'ORDER_CANCELLED' };
  if (order.status !== 'DELIVERED' || order.deliveredAt === null) {
    return { eligible: false, reason: 'NOT_DELIVERED' };
  }
  const paid = payments.find(({ status }) => status === 'SUCCEEDED');
  if (!paid) return { eligible: false, reason: 'NOT_PAID' };

  const deadline = new Date(order.deliveredAt.getTime() + windowDays * DAY_MS);
  if (asOf > deadline) return { eligible: false, reason: 'WINDOW_CLOSED' };
  return {
    eligible: true,
    paymentId: paid.id,
    amount: { amountMinor: paid.amountMinor, currency: paid.currency },
    deadline,
  };
}

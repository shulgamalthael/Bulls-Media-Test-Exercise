import { describe, expect, it } from 'vitest';
import type { PaymentView, RefundView } from '../../payments/types';
import { refundEligibility } from './refund-eligibility';

const delivered = { status: 'DELIVERED', deliveredAt: new Date('2026-01-01T00:00:00Z') } as const;
const inWindow = new Date('2026-01-10T00:00:00Z');

const paid = (refundStatus?: RefundView['status']): PaymentView => ({
  id: 'pay_1',
  invoiceId: 'inv_1',
  subscriptionId: null,
  orderId: 'ord_1',
  amountMinor: 500,
  currency: 'USD',
  status: 'SUCCEEDED',
  declineReason: null,
  createdAt: new Date('2025-12-30T00:00:00Z'),
  refunds: refundStatus
    ? [
        {
          id: 'ref_1',
          paymentId: 'pay_1',
          amountMinor: 500,
          currency: 'USD',
          status: refundStatus,
          requestedAt: inWindow,
          completedAt: null,
        },
      ]
    : [],
});

describe('refundEligibility', () => {
  it('allows a paid, delivered order up to and including the deadline', () => {
    const deadline = new Date('2026-01-31T00:00:00Z');
    expect(refundEligibility(delivered, [paid()], deadline, 30)).toEqual({
      eligible: true,
      paymentId: 'pay_1',
      amount: { amountMinor: 500, currency: 'USD' },
      deadline,
    });
  });

  it('allows a new request after an earlier one was rejected', () => {
    expect(refundEligibility(delivered, [paid('REJECTED')], inWindow, 30).eligible).toBe(true);
  });

  it.each([
    ['WINDOW_CLOSED', delivered, [paid()], new Date('2026-01-31T00:00:01Z')],
    ['ALREADY_REFUNDED', delivered, [paid('COMPLETED')], inWindow],
    ['REFUND_PENDING', delivered, [paid('PENDING')], inWindow],
    ['NOT_PAID', delivered, [{ ...paid(), status: 'DECLINED' as const }], inWindow],
    ['NOT_DELIVERED', { status: 'SHIPPED', deliveredAt: null } as const, [paid()], inWindow],
    ['ORDER_CANCELLED', { status: 'CANCELLED', deliveredAt: null } as const, [paid()], inWindow],
  ])('refuses with %s', (reason, order, payments, asOf) => {
    expect(refundEligibility(order, payments, asOf, 30)).toEqual({ eligible: false, reason });
  });
});

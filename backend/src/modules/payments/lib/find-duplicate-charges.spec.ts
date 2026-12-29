import { describe, expect, it } from 'vitest';
import type { PaymentView } from '../types';
import { findDuplicateCharges } from './find-duplicate-charges';

const payment = (id: string, overrides: Partial<PaymentView> = {}): PaymentView => ({
  id,
  invoiceId: 'inv_1',
  subscriptionId: null,
  orderId: null,
  amountMinor: 100,
  currency: 'USD',
  status: 'SUCCEEDED',
  declineReason: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  refunds: [],
  ...overrides,
});

describe('findDuplicateCharges', () => {
  it('reports two successful payments of one invoice, oldest first', () => {
    const later = payment('pay_2', { createdAt: new Date('2026-01-02T00:00:00Z') });
    expect(findDuplicateCharges([later, payment('pay_1')])).toEqual([
      { invoiceId: 'inv_1', paymentIds: ['pay_1', 'pay_2'] },
    ]);
  });

  it.each([
    ['a single payment', [payment('a')]],
    ['a decline followed by a success', [payment('a', { status: 'DECLINED' }), payment('b')]],
    ['equal amounts on different invoices', [payment('a'), payment('b', { invoiceId: 'inv_2' })]],
    ['payments without an invoice', [1, 2].map((n) => payment(`${n}`, { invoiceId: null }))],
  ])('does not report %s', (_name, payments) => {
    expect(findDuplicateCharges(payments)).toEqual([]);
  });
});

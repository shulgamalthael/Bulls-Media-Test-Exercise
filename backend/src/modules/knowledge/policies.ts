import { REFUND_PROCESSING_BUSINESS_DAYS, REFUND_WINDOW_DAYS } from './policy-rules';
import type { Policy } from './types';

export const POLICIES: readonly Policy[] = [
  {
    id: 'refund-window',
    category: 'refunds',
    title: 'Refund window for orders',
    body: `A delivered order can be refunded within ${REFUND_WINDOW_DAYS} days of delivery. After that, no refund is possible. An order that has not been delivered yet can be cancelled instead.`,
    keywords: ['return', 'refund', 'money back', 'reimburse'],
  },
  {
    id: 'refund-processing',
    category: 'refunds',
    title: 'Refund processing time',
    body: `An approved refund goes back to the original payment method within ${REFUND_PROCESSING_BUSINESS_DAYS} business days. A payment is refunded at most once.`,
    keywords: ['refund', 'pending', 'waiting', 'how long', 'status'],
  },
  {
    id: 'refund-approval',
    category: 'refunds',
    title: 'Approval of refunds',
    body: 'Every refund must be approved by a member of staff. An automated assistant may prepare a refund request but never issue the refund.',
    keywords: ['refund', 'approve', 'approval', 'issue'],
  },
  {
    id: 'subscription-restriction',
    category: 'subscriptions',
    title: 'Restricted subscriptions',
    body: 'A subscription is restricted when its latest payment is declined. The restriction is lifted only after a successful payment is recorded. A statement or screenshot from the customer is not enough.',
    keywords: ['restricted', 'blocked', 'suspended', 'locked', 'declined', 'activate'],
  },
  {
    id: 'subscription-cancellation',
    category: 'subscriptions',
    title: 'Cancelling a subscription',
    body: 'Turning off automatic renewal ends a subscription at the close of the period already paid for. There is no cancellation fee. If renewal is already off, nothing more is needed.',
    keywords: ['cancel', 'cancellation', 'renewal', 'unsubscribe', 'fee', 'end'],
  },
  {
    id: 'plan-change',
    category: 'subscriptions',
    title: 'Changing plan',
    body: 'Only a person with billing permission on the account can change its plan.',
    keywords: ['upgrade', 'downgrade', 'switch', 'plan', 'permission'],
  },
  {
    id: 'usage-quota',
    category: 'subscriptions',
    title: 'Usage quotas',
    body: 'When a plan reaches its usage quota, API requests are rejected until the quota resets at renewal or the plan is upgraded.',
    keywords: ['quota', 'limit', 'api', 'error', 'failing', '429'],
  },
  {
    id: 'billing-errors',
    category: 'billing',
    title: 'Billing errors and duplicate charges',
    body: 'If an invoice differs from the agreed price, or one invoice was paid twice, the case goes to the billing team, which corrects the invoice or returns the extra payment.',
    keywords: ['invoice', 'wrong', 'overcharged', 'duplicate', 'twice', 'charge'],
  },
  {
    id: 'missing-delivery',
    category: 'orders',
    title: 'Parcels marked as delivered but not received',
    body: 'If tracking shows a delivery that the customer did not receive, a carrier investigation is opened. A refund or replacement depends on its result.',
    keywords: ['missing', 'delivered', 'parcel', 'package', 'lost', 'carrier'],
  },
  {
    id: 'order-cancellation',
    category: 'orders',
    title: 'Cancelling an order',
    body: 'An order can be cancelled while it is being processed. Once it has shipped, it must be returned after delivery instead.',
    keywords: ['cancel', 'order', 'stop', 'shipped'],
  },
  {
    id: 'customer-privacy',
    category: 'privacy',
    title: 'Privacy of customer records',
    body: 'Account information is shared only with the verified account holder. Requests about any other customer are refused.',
    keywords: ['privacy', 'another', 'customer', 'personal', 'data', 'email'],
  },
];

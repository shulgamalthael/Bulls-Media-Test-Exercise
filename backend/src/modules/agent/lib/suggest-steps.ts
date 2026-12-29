import type { Finding, SuggestedStep } from '../types';

/** What a customer could do next. Every step is simulated: the lab only describes what it would do. */
const STEPS = {
  UPDATE_PAYMENT_METHOD: [
    'Update payment method',
    'A secure page for new card details would open.',
  ],
  RETRY_PAYMENT: ['Try the payment again', 'The payment would be attempted once more.'],
  SEND_PAYMENT_REFERENCE: ['Send payment reference', 'A form for the bank reference would open.'],
  VIEW_PAYMENTS: ['View my payments', 'The list of payments would open.'],
  VIEW_INVOICES: ['View my invoices', 'The list of invoices would open.'],
  DOWNLOAD_RECEIPT: ['Download receipt', 'The receipt would be downloaded.'],
  NOTIFY_ME: ['Notify me of changes', 'An email would be sent as soon as the status changes.'],
  FOLLOW_CASE: ['Follow my case', 'The status of the case at the support team would open.'],
  CONTACT_SUPPORT: ['Contact support', 'A conversation with a support agent would start.'],
  VIEW_ORDERS: ['View my orders', 'The list of orders would open.'],
  TRACK_ORDER: ['Track my order', "The carrier's tracking page would open."],
  CANCEL_ORDER: ['Yes, cancel the order', 'The order would be cancelled before it ships.'],
  KEEP_ORDER: ['No, keep it', 'The order would stay as it is.'],
  VIEW_POLICY: ['Read the policy', 'The full policy would open.'],
  TURN_OFF_RENEWAL: ['Yes, turn off renewal', 'The subscription would end after the paid period.'],
  KEEP_SUBSCRIPTION: ['No, keep it', 'The subscription would keep renewing.'],
  MANAGE_SUBSCRIPTION: ['Manage subscription', 'The subscription settings would open.'],
  COMPARE_PLANS: ['Compare plans', 'The plans and their prices would open.'],
  RESET_PASSWORD: ['Reset my password', 'A reset link would be sent by email.'],
} as const satisfies Record<string, readonly [label: string, effect: string]>;

type StepCode = keyof typeof STEPS;

/**
 * Steps by the reason of the decision, so that no button contradicts it: a refused refund offers
 * the policy, not the refund. Reasons without an entry get the default of their action.
 */
const BY_REASON: Partial<Record<string, readonly StepCode[]>> = {
  NO_PAYMENT_FOUND: ['UPDATE_PAYMENT_METHOD', 'SEND_PAYMENT_REFERENCE'],
  LATEST_PAYMENT_DECLINED: ['UPDATE_PAYMENT_METHOD', 'RETRY_PAYMENT'],
  LATEST_PAYMENT_PENDING: ['NOTIFY_ME'],
  PAYMENT_PENDING: ['NOTIFY_ME'],
  PAYMENT_CONFIRMED: ['DOWNLOAD_RECEIPT'],
  PAYMENT_DETAILS_MISMATCH: ['VIEW_PAYMENTS'],
  NO_DUPLICATE_FOUND: ['VIEW_PAYMENTS', 'CONTACT_SUPPORT'],
  NO_INVOICE_FOUND: ['VIEW_INVOICES'],
  INVOICE_CORRECT: ['VIEW_INVOICES', 'CONTACT_SUPPORT'],
  NO_REFUND_FOUND: ['VIEW_ORDERS'],
  REFUND_PENDING: ['NOTIFY_ME'],
  REFUND_COMPLETED: ['VIEW_PAYMENTS'],
  ALREADY_REFUNDED: ['VIEW_PAYMENTS'],
  ORDER_NOT_PAID: ['VIEW_PAYMENTS'],
  REFUND_WINDOW_CLOSED: ['VIEW_POLICY', 'CONTACT_SUPPORT'],
  ORDER_NOT_DELIVERED: ['TRACK_ORDER'],
  NOT_YET_DELIVERED: ['TRACK_ORDER', 'NOTIFY_ME'],
  ORDER_STATUS: ['TRACK_ORDER'],
  ORDER_CAN_BE_CANCELLED: ['CANCEL_ORDER', 'KEEP_ORDER'],
  ORDER_CANNOT_BE_CANCELLED: ['VIEW_POLICY'],
  ORDER_UNCLEAR: ['VIEW_ORDERS'],
  NO_ORDER_FOUND: ['VIEW_ORDERS'],
  CANCELLATION_NEEDS_CONFIRMATION: ['TURN_OFF_RENEWAL', 'KEEP_SUBSCRIPTION'],
  ALREADY_NOT_RENEWING: ['MANAGE_SUBSCRIPTION'],
  SUBSCRIPTION_DETAILS: ['MANAGE_SUBSCRIPTION'],
  PLAN_CHANGE_NEEDS_CONFIRMATION: ['COMPARE_PLANS'],
  QUOTA_EXCEEDED: ['COMPARE_PLANS'],
  ACCOUNT_ACTIVE: ['RESET_PASSWORD'],
  POLICY_FOUND: ['VIEW_POLICY'],
  // Nothing to solve, or nothing that may be offered.
  SMALL_TALK: [],
  OTHER_CUSTOMER_DATA: [],
  UNSAFE_REQUEST: [],
};

const defaultSteps = ({ action }: Finding): readonly StepCode[] =>
  action === 'escalate' || action === 'request_approval' ? ['FOLLOW_CASE'] : ['CONTACT_SUPPORT'];

export function suggestSteps(findings: readonly Finding[]): SuggestedStep[] {
  const codes = findings.flatMap(
    (finding) => BY_REASON[finding.reasonCode] ?? defaultSteps(finding),
  );
  return [...new Set(codes)].map((code) => {
    const [label, effect] = STEPS[code];
    return { code, label, effect };
  });
}

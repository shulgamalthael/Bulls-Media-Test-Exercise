import type { Intent } from '../types';

/** Tells a language model what each intent means. */
export const INTENT_DESCRIPTIONS: Record<Intent, string> = {
  payment_issue: 'A payment failed, is missing or is not recognised, or they ask about a payment.',
  duplicate_charge: 'They say they were charged more than once.',
  refund_request: 'They want money back.',
  refund_status: 'They ask about a refund that should already be under way.',
  subscription_activation: 'They want a subscription started or switched on.',
  subscription_cancellation: 'They want to end a subscription or its renewal.',
  subscription_restriction: 'Their subscription or account is blocked, limited or on hold.',
  subscription_info: 'They ask about their own plan, renewal date or usage.',
  plan_change: 'They want to move to another plan, or ask how their options compare.',
  order_status: 'They ask what they ordered, where it is or when it arrives.',
  delivery_problem:
    'A delivery is missing although it should have arrived, or is wrong or damaged.',
  order_cancellation: 'They want to cancel an order.',
  technical_support: 'A feature, page, connection or API does not work.',
  account_access: 'They cannot sign in or have lost their credentials.',
  invoice_problem: 'They say a bill, price or fee is wrong.',
  general_inquiry: 'A question about policies, prices, documents or opening hours.',
  human_request: 'They want to talk to a person.',
  small_talk: 'Only a greeting, thanks, or a question about the assistant itself.',
};

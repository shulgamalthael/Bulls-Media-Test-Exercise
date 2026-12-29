import type { Claim, Entities, Intent } from '../types';

const ISSUE_BY_CLAIM: Partial<Record<Claim, Intent>> = {
  CHARGED_TWICE: 'duplicate_charge',
  WRONG_AMOUNT: 'invoice_problem',
  NOT_DELIVERED: 'delivery_problem',
  REFUND_NOT_RECEIVED: 'refund_status',
  ACCESS_BLOCKED: 'subscription_restriction',
  SERVICE_FAILING: 'technical_support',
};

const REFUND_WORDS = /refund|reimburs|repa(?:y|id)|money|return|\bback\b|revers|credit/i;
/**
 * Words without which an intent is implausible. The model can be confidently wrong, and a
 * reply about a refund nobody mentioned is worse than a question.
 */
const REQUIRED_WORDS: Partial<Record<Intent, RegExp>> = {
  refund_request: REFUND_WORDS,
  refund_status: REFUND_WORDS,
  // "This is Mark from billing" is not a question about anything.
  general_inquiry:
    /\?|\b(?:what|how|which|when|where|who|do you|can i|is there|tell me|explain)\b/i,
  duplicate_charge:
    /^(?=[^]*(?:charg|bill|pa(?:y|id)|fee|money|debit|deduct|withdraw|took|taken|collect|card|statement|bank|account|order|purchase|transaction|amount|[$€£]|\d))[^]*(?:twice|\btwo\b|\b2x?\b|double|duplicate|second|again|repeat|same|once)/i,
  subscription_info:
    /subscri|\bplans?\b|premium|\bpro\b|\bbasic\b|business|renew|\btier\b|package|member|bill|charge|\bpay|expir|quota|usage|allowance|limit|requests?\b|calls?\b|account/i,
  human_request:
    /human|person|people|someone|somebody|anyone|agent|representative|manager|supervisor|operator|staff|team|employee|colleague|specialist|advis[eo]r|support|service|\b(?:speak|talk|call|ring|phone|contact)\b|robot|\bbots?\b/i,
  // Off-topic messages tend to end up here, and would be passed to engineers for nothing.
  technical_support:
    /\b(?:apps?|api|sdk|(?:web)?site|pages?|servers?|service|software|system|features?|errors?|exception|crash\w*|bugs?|fail\w*|fr[eo]ez\w*|frozen|stuck|slow|down|blank|broken|unreachable|load\w*|sync\w*|updates?|upload\w*|download\w*|exports?|imports?|reports?|buttons?|click\w*|dashboard|charts?|search|screens?|notifications?|webhooks?|endpoints?|integrat\w*|connect\w*|requests?|calls?|data|install\w*|browser|phone|mobile|video|print\w*|pdf|time[sd]? ?out|(?:not|n't|stopped|stops) work\w*|signal|network|internet|coverage|problems?|issues?|trouble)\b/i,
};

const EXPLICIT_REFUND_REQUEST =
  /\brefund (?:my|me|the|this|order|ord[_-]\w+)\b|\b(?:want|need|like|request|give me)\b[^.!?]{0,20}\ba (?:full )?refund\b|\brefund\b[^.!?]*\bprocess it\b|\b(?:want|send|give|return)\b(?: me| us)?(?: my| the| our)?(?: money| payment| [$€£]?\d[\d.,]*(?: \w+)?) back\b/i;

/** "Where is my webcam?" asks about an order, unless the thing cannot be shipped. */
const ASKS_WHERE =
  /\bwhere(?:'s| is| are) (?:my|the) (?!\w*\s?(?:refund|money|invoice|receipt|account|subscription|plan|payment|password|code|key|settings?|page|button)\b)/i;

export interface Understanding {
  message: string;
  /** Intents the ML model is confident about. */
  intents: readonly Intent[];
  claims: readonly Claim[];
  entities: Pick<Entities, 'orderIds' | 'paymentIds'>;
}

/**
 * A language model reads the whole message, so its topics need no further evidence, except that
 * a refund, which can lead to a payout, must have been mentioned. Without a topic, only what the
 * message says explicitly counts.
 */
export function resolveTopics(understanding: Understanding): Intent[] {
  const { message, intents } = understanding;
  const issues = new Set(
    intents.filter((intent) => intent !== 'refund_request' || REFUND_WORDS.test(message)),
  );
  if (issues.size > 1) issues.delete('small_talk');
  return issues.size > 0 ? [...issues] : resolveIssues({ ...understanding, intents: [] });
}

/** Combines the model's intents with what the message says explicitly. */
export function resolveIssues({ message, intents, claims, entities }: Understanding): Intent[] {
  const issues = new Set(intents.filter((intent) => REQUIRED_WORDS[intent]?.test(message) ?? true));
  for (const claim of claims) {
    const issue = ISSUE_BY_CLAIM[claim];
    if (issue) issues.add(issue);
  }
  if (EXPLICIT_REFUND_REQUEST.test(message) && !claims.includes('REFUND_NOT_RECEIVED')) {
    issues.delete('refund_status');
    issues.add('refund_request');
  }
  if (ASKS_WHERE.test(message)) issues.add('order_status');
  // A polite word is not a request of its own.
  if (issues.size > 1) issues.delete('small_talk');
  // Weaker signals count only when nothing else explains the message.
  if (issues.size === 0 && entities.orderIds.length > 0) issues.add('order_status');
  if (issues.size === 0 && (entities.paymentIds.length > 0 || claims.includes('PAYMENT_MADE'))) {
    issues.add('payment_issue');
  }
  return [...issues];
}

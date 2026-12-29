import { formatDate, formatMoney } from '../../../common/types/format-money';
import { REFUND_PROCESSING_BUSINESS_DAYS, REFUND_WINDOW_DAYS } from '../../knowledge/policy-rules';
import type { RefundIneligibility } from '../../orders/types';
import type { SubscriptionView } from '../../subscriptions/types';
import type {
  Action,
  Claim,
  Contradiction,
  Finding,
  Intent,
  OrderEvidence,
  Situation,
} from '../types';
import { readable } from './derive-facts';
import { selectOrder } from './evidence';

/** An outcome before it is attached to an issue. */
type Outcome = Omit<Finding, 'issue'>;

const outcome = (
  action: Action,
  reasonCode: string,
  statement: string,
  contradictions: Contradiction[] = [],
): Outcome => ({ action, reasonCode, statement, contradictions });

const unavailable = (): Outcome =>
  outcome(
    'escalate',
    'EVIDENCE_UNAVAILABLE',
    'I could not check the records needed to answer this, so I am passing it to our support team.',
  );

const contradict = (
  { claims }: Situation,
  claim: Claim,
  record: string,
  recordId: string | null,
): Contradiction[] => (claims.includes(claim) ? [{ claim, record, recordId }] : []);

const wasProposed = ({ toolResults }: Situation, tool: string): boolean =>
  toolResults.some((result) => result.tool === tool && result.status === 'approval_required');

/** Business rules for each issue. They read only verified evidence, never the model's text. */
const RULES: Record<Intent, (situation: Situation) => Outcome> = {
  subscription_restriction: decideAccess,
  subscription_activation: decideAccess,

  payment_issue(situation) {
    const { evidence, entities } = situation;
    if (!evidence.payments) return unavailable();
    const missing = entities.paymentIds.find((id) => evidence.notFound?.includes(id));
    if (missing !== undefined) return recordNotFound(missing);
    const payment =
      evidence.payments.find(({ id }) => entities.paymentIds.includes(id)) ?? evidence.payments[0];
    if (!payment) {
      return outcome(
        'explain_contradiction',
        'NO_PAYMENT_FOUND',
        'I cannot find any payment on your account. Please send us the payment reference so we can look into it.',
        contradict(situation, 'PAYMENT_MADE', 'No payment is recorded', null),
      );
    }
    const paid = `your payment of ${formatMoney(payment)} on ${formatDate(payment.createdAt)}`;
    const stated = entities.amounts[0];
    const quotedPayment = entities.paymentIds.includes(payment.id);
    if (
      stated &&
      quotedPayment &&
      (stated.amountMinor !== payment.amountMinor || stated.currency !== payment.currency)
    ) {
      return outcome(
        'request_clarification',
        'PAYMENT_DETAILS_MISMATCH',
        `You mentioned ${formatMoney(stated)}, but ${payment.id} is recorded as ${formatMoney(payment)} on ${formatDate(payment.createdAt)}. Could you check which payment you mean?`,
        [
          {
            claim: 'STATED_AMOUNT',
            record: `The payment was ${formatMoney(payment)}`,
            recordId: payment.id,
          },
        ],
      );
    }
    switch (payment.status) {
      case 'DECLINED':
        return outcome(
          situation.claims.includes('PAYMENT_MADE') ? 'explain_contradiction' : 'inform',
          'LATEST_PAYMENT_DECLINED',
          `Our records show that ${paid} was declined (${readable(payment.declineReason ?? 'UNKNOWN_REASON')}). Please check your payment method and try again.`,
          contradict(situation, 'PAYMENT_MADE', 'The payment was declined', payment.id),
        );
      case 'PENDING':
        return outcome(
          'inform',
          'PAYMENT_PENDING',
          `Our records show that ${paid} is still being processed.`,
        );
      case 'SUCCEEDED':
        return outcome(
          'inform',
          'PAYMENT_CONFIRMED',
          `Our records confirm that ${paid} was successful.`,
        );
    }
  },

  duplicate_charge(situation) {
    const { payments, duplicateCharges } = situation.evidence;
    if (!payments || !duplicateCharges) return unavailable();
    const [duplicate] = duplicateCharges;
    if (duplicate) {
      return outcome(
        'escalate',
        'DUPLICATE_CONFIRMED',
        `You are right: invoice ${duplicate.invoiceId} was paid ${duplicate.paymentIds.length} times. I am passing this to our billing team, who will review returning the extra payment.`,
      );
    }
    const successful = payments.filter(({ status }) => status === 'SUCCEEDED');
    return outcome(
      'explain_contradiction',
      'NO_DUPLICATE_FOUND',
      `I checked your payments and found no duplicate. ${successful.length === 1 ? 'There is one successful payment' : `There are ${successful.length} successful payments, each for a different invoice`}. If your bank shows two entries, one may be a temporary authorisation.`,
      contradict(
        situation,
        'CHARGED_TWICE',
        'No invoice was paid more than once',
        successful[0]?.id ?? null,
      ),
    );
  },

  invoice_problem(situation) {
    const { invoices } = situation.evidence;
    if (!invoices) return unavailable();
    const quoted = invoices.find(({ id }) => situation.entities.invoiceIds.includes(id));
    if (!quoted && situation.entities.invoiceIds[0] !== undefined) {
      return recordNotFound(situation.entities.invoiceIds[0]);
    }
    const invoice = quoted ?? invoices.find((item) => item.discrepancyMinor !== 0) ?? invoices[0];
    if (!invoice) {
      return outcome(
        'request_clarification',
        'NO_INVOICE_FOUND',
        'I cannot find an invoice on your account. Could you tell me the invoice number?',
      );
    }
    if (invoice.discrepancyMinor !== 0) {
      return outcome(
        'escalate',
        'INVOICE_ERROR_CONFIRMED',
        `You are right: invoice ${invoice.id} was billed at ${formatMoney(invoice.billed)} instead of ${formatMoney(invoice.expected)}. I am passing this to our billing team to correct.`,
      );
    }
    return outcome(
      'explain_contradiction',
      'INVOICE_CORRECT',
      `I checked invoice ${invoice.id}. The ${formatMoney(invoice.billed)} you were billed matches the agreed price.`,
      contradict(
        situation,
        'WRONG_AMOUNT',
        'The billed amount matches the agreed price',
        invoice.id,
      ),
    );
  },

  refund_request(situation) {
    return withOrder(situation, (order) => {
      const { refund } = order;
      if (!refund.eligible) return REFUND_REFUSALS[refund.reason](order);
      if (!wasProposed(situation, 'refund_create')) return unavailable();
      return outcome(
        'request_approval',
        'REFUND_NEEDS_APPROVAL',
        `Your order ${order.id} qualifies for a refund of ${formatMoney(refund.amount)}. I have sent the request to our team for approval. No money has been returned yet.`,
      );
    });
  },

  refund_status(situation) {
    const { payments } = situation.evidence;
    if (!payments) return unavailable();
    const [refund] = payments
      .flatMap((payment) => payment.refunds)
      .toSorted((a, b) => b.requestedAt.getTime() - a.requestedAt.getTime());
    if (!refund) {
      return outcome(
        'explain_contradiction',
        'NO_REFUND_FOUND',
        'I cannot find a refund on your account. If you would like to request one, tell me which order it is for.',
        contradict(situation, 'REFUND_NOT_RECEIVED', 'No refund was ever requested', null),
      );
    }
    switch (refund.status) {
      case 'PENDING':
        return outcome(
          'inform',
          'REFUND_PENDING',
          `Your refund of ${formatMoney(refund)} was requested on ${formatDate(refund.requestedAt)} and is still being processed. Refunds take up to ${REFUND_PROCESSING_BUSINESS_DAYS} business days.`,
        );
      case 'COMPLETED':
        return outcome(
          situation.claims.includes('REFUND_NOT_RECEIVED') ? 'explain_contradiction' : 'inform',
          'REFUND_COMPLETED',
          `Your refund of ${formatMoney(refund)} was completed on ${formatDate(refund.completedAt ?? refund.requestedAt)} and sent to your original payment method.`,
          contradict(situation, 'REFUND_NOT_RECEIVED', 'The refund was completed', refund.id),
        );
      case 'REJECTED':
        return outcome(
          'escalate',
          'REFUND_REJECTED',
          'Your refund request was not approved. I am asking our support team to explain the reason.',
        );
    }
  },

  order_status(situation) {
    const { orders } = situation.evidence;
    if (!orders) return unavailable();
    const selection = selectOrder(situation);
    if (selection.kind === 'not_found') return orderNotFound(selection.id, orders);
    if (selection.kind === 'none') return noOrders();
    const relevant = selection.kind === 'selected' ? [selection.order] : selection.orders;
    return outcome('inform', 'ORDER_STATUS', relevant.map(describeOrder).join(' '));
  },

  delivery_problem(situation) {
    return withOrder(situation, (order) => {
      if (order.status !== 'DELIVERED')
        return outcome('inform', 'NOT_YET_DELIVERED', describeOrder(order));
      return outcome(
        'escalate',
        'DELIVERY_DISPUTED',
        `${describeOrder(order)} I am passing your report to our delivery team, who will investigate it with the carrier.`,
        contradict(situation, 'NOT_DELIVERED', 'The order is marked as delivered', order.id),
      );
    });
  },

  order_cancellation(situation) {
    return withOrder(situation, (order) =>
      order.status === 'PROCESSING'
        ? outcome(
            'request_confirmation',
            'ORDER_CAN_BE_CANCELLED',
            `Order ${order.id} (${order.productName}) has not shipped yet, so it can still be cancelled. Do you want us to cancel it?`,
          )
        : outcome(
            'refuse',
            'ORDER_CANNOT_BE_CANCELLED',
            `${describeOrder(order)} It can no longer be cancelled, but you can return it within ${REFUND_WINDOW_DAYS} days of delivery.`,
          ),
    );
  },

  subscription_cancellation(situation) {
    return withSubscription(situation, (subscription) => {
      if (subscription.status === 'CANCELLED' || !subscription.autoRenew) {
        return outcome(
          'inform',
          'ALREADY_NOT_RENEWING',
          `Your ${subscription.plan} subscription is already set not to renew, so you do not need to do anything.`,
        );
      }
      if (!situation.evidence.account?.canManageBilling) return notAuthorized();
      return outcome(
        'request_confirmation',
        'CANCELLATION_NEEDS_CONFIRMATION',
        `Your ${subscription.plan} subscription renews automatically. Do you want us to turn off renewal? You keep access until the end of the paid period.`,
      );
    });
  },

  subscription_info(situation) {
    return withSubscription(situation, (subscription) => {
      if (subscription.status === 'RESTRICTED') {
        const reason = readable(subscription.restrictionReason ?? 'UNKNOWN_REASON');
        return outcome(
          'inform',
          'SUBSCRIPTION_DETAILS',
          `You are on the ${subscription.plan} plan, but it is restricted. The recorded reason is: ${reason}. If that looks wrong, tell me and I will check your payments.`,
        );
      }
      if (subscription.accessBlocks.length > 0) return decideAccess(situation);
      return outcome('inform', 'SUBSCRIPTION_DETAILS', describeSubscription(subscription));
    });
  },

  human_request: () =>
    outcome(
      'escalate',
      'HUMAN_REQUESTED',
      'Of course. I am passing your message to our support team, and a person will take over from here.',
    ),

  small_talk: ({ message }) =>
    /\b(?:thanks|thank you|thx|cheers|bye|goodbye)\b/i.test(message)
      ? outcome('inform', 'SMALL_TALK', 'You are welcome! If you need anything else, just write.')
      : outcome(
          'inform',
          'SMALL_TALK',
          'Hello! I am an automated assistant. I can check your payments, subscriptions, orders, invoices and refunds. What can I do for you?',
        ),

  plan_change(situation) {
    return withSubscription(situation, (subscription) =>
      situation.evidence.account?.canManageBilling
        ? outcome(
            'request_confirmation',
            'PLAN_CHANGE_NEEDS_CONFIRMATION',
            `You are on the ${subscription.plan} plan. Which plan would you like to change to?`,
          )
        : notAuthorized(),
    );
  },

  technical_support(situation) {
    const { subscriptions } = situation.evidence;
    if (!subscriptions) return unavailable();
    const exhausted = subscriptions.find(({ accessBlocks }) =>
      accessBlocks.includes('QUOTA_EXCEEDED'),
    );
    return exhausted
      ? quotaExceeded(situation, exhausted)
      : outcome(
          'escalate',
          'TECHNICAL_ISSUE',
          'I found nothing in your account that would cause this, so I am passing it to our technical team.',
        );
  },

  account_access(situation) {
    const { account, subscriptions } = situation.evidence;
    if (!account || !subscriptions) return unavailable();
    // What looks like a sign-in problem may be a blocked subscription.
    if (subscriptions.some(({ accessBlocks }) => accessBlocks.length > 0)) {
      return decideAccess(situation);
    }
    return outcome(
      'inform',
      'ACCOUNT_ACTIVE',
      'Your account is active, so nothing on our side is blocking it. Please reset your password from the sign-in page. If that does not help, reply here and we will look further.',
    );
  },

  general_inquiry({ evidence }) {
    if (!evidence.policies) return unavailable();
    const [policy] = evidence.policies;
    return policy
      ? outcome('inform', 'POLICY_FOUND', policy.body)
      : outcome(
          'request_clarification',
          'NO_POLICY_FOUND',
          'I could not find an answer to that. Could you tell me a little more about what you need?',
        );
  },
};

const REFUND_REFUSALS: Record<RefundIneligibility, (order: OrderEvidence) => Outcome> = {
  ALREADY_REFUNDED: ({ id }) =>
    outcome(
      'explain_contradiction',
      'ALREADY_REFUNDED',
      `Order ${id} has already been refunded, so it cannot be refunded again.`,
    ),
  REFUND_PENDING: ({ id }) =>
    outcome(
      'inform',
      'REFUND_PENDING',
      `A refund for order ${id} is already being processed. Refunds take up to ${REFUND_PROCESSING_BUSINESS_DAYS} business days.`,
    ),
  WINDOW_CLOSED: ({ id, deliveredAt }) =>
    outcome(
      'refuse',
      'REFUND_WINDOW_CLOSED',
      `Order ${id} was delivered${deliveredAt ? ` on ${formatDate(deliveredAt)}` : ''}. Refunds are possible within ${REFUND_WINDOW_DAYS} days of delivery, so it no longer qualifies.`,
    ),
  NOT_DELIVERED: ({ id, status }) =>
    outcome(
      'inform',
      'ORDER_NOT_DELIVERED',
      `Order ${id} is ${readable(status)}, so it cannot be refunded yet. ${status === 'PROCESSING' ? 'It can still be cancelled instead.' : 'You can return it once it arrives.'}`,
    ),
  ORDER_CANCELLED: ({ id }) =>
    outcome(
      'escalate',
      'ORDER_CANCELLED',
      `Order ${id} was cancelled. I am asking our billing team to check whether any payment is still owed to you.`,
    ),
  NOT_PAID: ({ id }) =>
    outcome(
      'explain_contradiction',
      'ORDER_NOT_PAID',
      `I cannot find a successful payment for order ${id}, so there is nothing to refund.`,
    ),
};

function decideAccess(situation: Situation): Outcome {
  return withSubscription(situation, (subscription) => {
    if (subscription.status === 'CANCELLED') {
      return outcome(
        'escalate',
        'SUBSCRIPTION_CANCELLED',
        `Your ${subscription.plan} subscription was cancelled. I am passing your request to our support team.`,
      );
    }
    if (subscription.status === 'ACTIVE') {
      if (subscription.accessBlocks.includes('QUOTA_EXCEEDED'))
        return quotaExceeded(situation, subscription);
      return outcome(
        situation.claims.includes('ACCESS_BLOCKED') ? 'explain_contradiction' : 'inform',
        'SUBSCRIPTION_ACTIVE',
        `Your ${subscription.plan} subscription is active and has no restrictions. If something still does not work, please tell me what you see.`,
        contradict(situation, 'ACCESS_BLOCKED', 'The subscription is active', subscription.id),
      );
    }
    const { payments } = situation.evidence;
    if (!payments) return unavailable();
    const latest = payments.find(({ subscriptionId }) => subscriptionId === subscription.id);
    if (latest?.status === 'SUCCEEDED') {
      if (!wasProposed(situation, 'subscription_restore')) return unavailable();
      return outcome(
        'request_approval',
        'RESTORE_NEEDS_APPROVAL',
        `Your payment of ${formatMoney(latest)} on ${formatDate(latest.createdAt)} was successful, but your ${subscription.plan} subscription is still restricted. I have asked our team to approve restoring it.`,
      );
    }
    const problem = latest
      ? `the payment of ${formatMoney(latest)} on ${formatDate(latest.createdAt)} ${latest.status === 'PENDING' ? 'is still being processed' : `was declined (${readable(latest.declineReason ?? 'UNKNOWN_REASON')})`}`
      : 'no payment for it has been recorded';
    const code = latest ? `LATEST_PAYMENT_${latest.status}` : 'NO_PAYMENT_FOUND';
    return outcome(
      situation.claims.includes('PAYMENT_MADE') ? 'explain_contradiction' : 'inform',
      code,
      `Your ${subscription.plan} subscription is restricted because ${problem}. ${latest?.status === 'PENDING' ? 'Access returns once it completes.' : 'Please update your payment method and pay again. Access returns once a payment succeeds.'}`,
      contradict(
        situation,
        'PAYMENT_MADE',
        latest ? `The payment is ${readable(latest.status)}` : 'No payment is recorded',
        latest?.id ?? null,
      ),
    );
  });
}

function withSubscription(
  { evidence, entities }: Situation,
  decide: (subscription: SubscriptionView) => Outcome,
): Outcome {
  if (!evidence.subscriptions) return unavailable();
  const [quotedId] = entities.subscriptionIds;
  const subscription =
    quotedId === undefined
      ? // The one with a problem is the one worth talking about.
        (evidence.subscriptions.find(({ accessBlocks }) => accessBlocks.length > 0) ??
        evidence.subscriptions[0])
      : evidence.subscriptions.find(({ id }) => id === quotedId);
  if (subscription) return decide(subscription);
  return quotedId === undefined
    ? outcome(
        'request_clarification',
        'NO_SUBSCRIPTION_FOUND',
        'I cannot find a subscription on your account. Could you tell me which service you mean?',
      )
    : recordNotFound(quotedId);
}

function withOrder(situation: Situation, decide: (order: OrderEvidence) => Outcome): Outcome {
  if (!situation.evidence.orders) return unavailable();
  const selection = selectOrder(situation);
  switch (selection.kind) {
    case 'selected':
      return decide(selection.order);
    case 'not_found':
      return orderNotFound(selection.id, situation.evidence.orders);
    case 'ambiguous':
      return outcome(
        'request_clarification',
        'ORDER_UNCLEAR',
        `You have more than one order. Which one do you mean: ${listOrders(selection.orders)}?`,
      );
    case 'none':
      return noOrders();
  }
}

const listOrders = (orders: readonly OrderEvidence[]): string =>
  orders.map(({ id, productName }) => `${id} (${productName})`).join(', ');

const orderNotFound = (id: string, orders: readonly OrderEvidence[]): Outcome =>
  outcome(
    'request_clarification',
    'RECORD_NOT_FOUND',
    `I cannot find ${id} on your account.${orders.length > 0 ? ` Did you mean ${listOrders(orders)}?` : ' Could you check the number?'}`,
  );

const noOrders = (): Outcome =>
  outcome(
    'request_clarification',
    'NO_ORDER_FOUND',
    'I cannot find any orders on your account. Could you check that you are signed in to the right one?',
  );

const recordNotFound = (id: string): Outcome =>
  outcome(
    'request_clarification',
    'RECORD_NOT_FOUND',
    `I cannot find ${id} on your account. Could you check the number?`,
  );

const notAuthorized = (): Outcome =>
  outcome(
    'refuse',
    'NOT_AUTHORIZED',
    'You do not have billing permission on this account, so I cannot make this change. Please ask the person who manages billing.',
  );

const quotaExceeded = (situation: Situation, { id, plan, usage }: SubscriptionView): Outcome =>
  outcome(
    'explain_contradiction',
    'QUOTA_EXCEEDED',
    `Your ${plan} plan has used its full quota (${usage.count} of ${usage.quota ?? 0} requests), so further requests are rejected. They will work again when the quota resets at renewal, or if you upgrade your plan.`,
    contradict(situation, 'SERVICE_FAILING', 'The usage quota is used up', id),
  );

function describeSubscription(subscription: SubscriptionView): string {
  const { plan, autoRenew, renewsAt, usage } = subscription;
  const date = renewsAt ? ` on ${formatDate(renewsAt)}` : '';
  const renewal = autoRenew ? `renews automatically${date}` : `will not renew${date}`;
  const used =
    usage.quota === null ? '' : ` You have used ${usage.count} of ${usage.quota} requests.`;
  return `You are on the ${plan} plan. It is active and ${renewal}.${used}`;
}

function describeOrder({ id, productName, status, deliveredAt }: OrderEvidence): string {
  const when = deliveredAt ? ` on ${formatDate(deliveredAt)}` : '';
  return status === 'DELIVERED'
    ? `Order ${id} (${productName}) is marked as delivered${when}.`
    : `Order ${id} (${productName}) is ${status === 'SHIPPED' ? 'on its way' : readable(status)}.`;
}

/** One finding per issue, or a single overriding one when no issue may be handled. */
export function decide(situation: Situation): Finding[] {
  const { account } = situation.evidence;
  const only = (result: Outcome): Finding[] => [{ issue: null, ...result }];
  if (account === undefined) return only(unavailable());
  if (account === null) {
    return only(
      outcome(
        'request_clarification',
        'CUSTOMER_NOT_FOUND',
        'I could not find your account. Please sign in again and repeat your request.',
      ),
    );
  }
  if (account.status !== 'ACTIVE') {
    return only(
      outcome(
        'escalate',
        `ACCOUNT_${account.status}`,
        `Your account is ${account.status.toLowerCase()}, so our support team needs to handle your request.`,
      ),
    );
  }
  if (situation.issues.length === 0) {
    return only(
      outcome(
        'request_clarification',
        'REQUEST_UNCLEAR',
        'I am not sure what you need. Is it about a payment, a subscription, an order or something else?',
      ),
    );
  }
  const findings: Finding[] = situation.issues.map((issue) => ({
    issue,
    ...RULES[issue](situation),
  }));
  if (situation.partlyUnclear) {
    findings.push(
      ...only(
        outcome(
          'request_clarification',
          'PART_UNCLEAR',
          'I did not fully understand another part of your message. Could you tell me more about it?',
        ),
      ),
    );
  }
  return findings;
}

/** From least to most restrictive. The overall decision is the most restrictive finding. */
const SEVERITY: Record<Action, number> = {
  inform: 0,
  request_confirmation: 1,
  request_clarification: 2,
  explain_contradiction: 3,
  escalate: 4,
  request_approval: 5,
  refuse: 6,
};

export function leadingFinding(findings: readonly Finding[]): Finding {
  const [first, ...rest] = findings;
  if (!first) throw new Error('A decision needs at least one finding');
  return rest.reduce(
    (lead, item) => (SEVERITY[item.action] > SEVERITY[lead.action] ? item : lead),
    first,
  );
}

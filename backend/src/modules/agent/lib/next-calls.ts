import type { Intent, Situation, ToolCall } from '../types';
import { selectOrder } from './evidence';

const NEEDS_SUBSCRIPTION: readonly Intent[] = [
  'subscription_restriction',
  'subscription_activation',
  'subscription_cancellation',
  'subscription_info',
  'plan_change',
  'technical_support',
  'account_access',
];
const NEEDS_PAYMENTS: readonly Intent[] = [
  'payment_issue',
  'duplicate_charge',
  'invoice_problem',
  'refund_status',
];
const NEEDS_ORDERS: readonly Intent[] = [
  'order_status',
  'delivery_problem',
  'order_cancellation',
  'refund_request',
];
const MAX_QUERY = 200;

/** Calls are identical if the tool and its arguments are. */
export function callKey({ tool, arguments: args }: ToolCall): string {
  const sorted = Object.entries(args).toSorted(([a], [b]) => a.localeCompare(b));
  return `${tool}:${JSON.stringify(sorted)}`;
}

/**
 * The evidence still needed for a safe decision, given what is already known. Empty when
 * nothing is missing. The mock provider plans with this, and the planner uses it to
 * complete the plan of any other provider.
 */
export function nextCalls(situation: Situation): ToolCall[] {
  const { issues, entities, evidence, message, toolResults } = situation;
  const has = (group: readonly Intent[]): boolean => issues.some((issue) => group.includes(issue));
  const calls: ToolCall[] = [];
  const add = (tool: string, args: Record<string, string> = {}): void => {
    calls.push({ tool, arguments: args });
  };

  if (has(NEEDS_SUBSCRIPTION)) add('subscription_lookup');

  const accessIssue = has([
    'subscription_restriction',
    'subscription_activation',
    'account_access',
  ]);
  const restricted = evidence.subscriptions?.find(({ status }) => status === 'RESTRICTED');
  if (has(NEEDS_PAYMENTS) || (accessIssue && restricted)) {
    const [paymentId, ...otherIds] = entities.paymentIds;
    const onlyThisPayment = issues.length === 1 && has(['payment_issue']) && otherIds.length === 0;
    add('payment_lookup', paymentId !== undefined && onlyThisPayment ? { paymentId } : {});
  }

  if (has(NEEDS_ORDERS)) {
    const [orderId, ...otherIds] = entities.orderIds;
    const single = orderId !== undefined && otherIds.length === 0;
    add('order_lookup', single ? { orderId } : {});
    // A wrong ID: list the customer's own orders so the reply can help them find it.
    if (single && evidence.notFound?.includes(orderId)) add('order_lookup');
  }

  if (has(['general_inquiry'])) add('knowledge_search', { query: message.slice(0, MAX_QUERY) });

  if (has(['refund_request']) && evidence.orders) {
    const selection = selectOrder(situation);
    if (selection.kind === 'selected' && selection.order.refund.eligible) {
      add('refund_create', { orderId: selection.order.id });
    }
  }
  if (accessIssue && restricted && evidence.payments) {
    const latest = evidence.payments.find(({ subscriptionId }) => subscriptionId === restricted.id);
    if (latest?.status === 'SUCCEEDED') {
      add('subscription_restore', { subscriptionId: restricted.id });
    }
  }

  const done = new Set(toolResults.map(callKey));
  return calls.filter((call) => !done.has(callKey(call)));
}

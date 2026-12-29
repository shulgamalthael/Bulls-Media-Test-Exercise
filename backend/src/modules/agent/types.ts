import type { Money } from '../../common/types/money';
import type { CustomerView } from '../customers/types';
import type { Policy } from '../knowledge/types';
import type { OrderView, RefundEligibility } from '../orders/types';
import type { DuplicateCharge, InvoiceView, PaymentView } from '../payments/types';
import type { SubscriptionView } from '../subscriptions/types';

/**
 * Must match the taxonomy of the ML model (ml/src/taxonomy.py), except for its "off_topic":
 * that is no request, so the agent ignores it and asks what the customer needs.
 */
export const INTENTS = [
  'payment_issue',
  'duplicate_charge',
  'refund_request',
  'refund_status',
  'subscription_activation',
  'subscription_cancellation',
  'subscription_restriction',
  'subscription_info',
  'plan_change',
  'order_status',
  'delivery_problem',
  'order_cancellation',
  'technical_support',
  'account_access',
  'invoice_problem',
  'general_inquiry',
  'human_request',
  'small_talk',
] as const;
export type Intent = (typeof INTENTS)[number];

export const isIntent = (value: string): value is Intent =>
  (INTENTS as readonly string[]).includes(value);

/** Things a customer says about the facts. A claim is never treated as a fact. */
export const CLAIMS = [
  'PAYMENT_MADE',
  'CHARGED_TWICE',
  'WRONG_AMOUNT',
  'NOT_DELIVERED',
  'REFUND_NOT_RECEIVED',
  'ACCESS_BLOCKED',
  'SERVICE_FAILING',
] as const;
export type Claim = (typeof CLAIMS)[number];

export interface Entities {
  customerIds: string[];
  orderIds: string[];
  paymentIds: string[];
  subscriptionIds: string[];
  invoiceIds: string[];
  refundIds: string[];
  emails: string[];
  amounts: Money[];
  /** ISO dates. */
  dates: string[];
  productNames: string[];
}

export type AccountEvidence = Pick<CustomerView, 'id' | 'status' | 'canManageBilling'>;
export type OrderEvidence = OrderView & { refund: RefundEligibility };

/** Verified records. A missing key means "not looked up", which is not the same as "none". */
export interface Evidence {
  account?: AccountEvidence | null;
  subscriptions?: SubscriptionView[];
  payments?: PaymentView[];
  invoices?: InvoiceView[];
  duplicateCharges?: DuplicateCharge[];
  orders?: OrderEvidence[];
  policies?: Pick<Policy, 'id' | 'title' | 'body'>[];
  /** Identifiers the customer quoted that do not match any of their records. */
  notFound?: string[];
}

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface ToolCall {
  tool: string;
  arguments: Record<string, unknown>;
}

export type ToolStatus = 'succeeded' | 'failed' | 'rejected' | 'approval_required';

export interface ToolResult {
  tool: string;
  arguments: Record<string, unknown>;
  riskLevel: RiskLevel;
  status: ToolStatus;
  evidence: Evidence;
  approvalId: string | null;
  error: string | null;
  attempts: number;
  durationMs: number;
}

/** What has been understood and learned so far; the input to planning and decisions. */
export interface Situation {
  message: string;
  issues: Intent[];
  /** A question in the message was not understood, although other parts were. */
  partlyUnclear: boolean;
  claims: Claim[];
  entities: Entities;
  evidence: Evidence;
  toolResults: ToolResult[];
}

export const ACTIONS = [
  'inform',
  'request_confirmation',
  'request_clarification',
  'explain_contradiction',
  'escalate',
  'request_approval',
  'refuse',
] as const;
export type Action = (typeof ACTIONS)[number];

export interface Contradiction {
  claim: Claim | 'STATED_AMOUNT';
  /** What the records say instead. */
  record: string;
  recordId: string | null;
}

/** The outcome for one of the customer's issues. */
export interface Finding {
  issue: Intent | null;
  action: Action;
  reasonCode: string;
  /** Customer-facing explanation, built only from verified records. */
  statement: string;
  contradictions: Contradiction[];
}

/** Something the customer could do next. The lab simulates it. */
export interface SuggestedStep {
  code: string;
  label: string;
  /** What would happen in a real system. */
  effect: string;
}

export interface Fact {
  code: string;
  statement: string;
  recordId: string | null;
  source: string;
}

export type SafetyEvent =
  | 'PROMPT_INJECTION_SUSPECTED'
  | 'OTHER_CUSTOMER_DATA_REQUESTED'
  | 'TOOL_CALL_REJECTED'
  | 'RESPONSE_REJECTED'
  | 'LIMIT_REACHED';

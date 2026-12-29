export type Tone = 'ok' | 'warn' | 'bad' | 'neutral';

const ACTIONS: Record<string, { label: string; tone: Tone }> = {
  inform: { label: 'Answer with verified facts', tone: 'ok' },
  request_confirmation: { label: 'Ask the customer to confirm', tone: 'neutral' },
  request_clarification: { label: 'Ask for more information', tone: 'neutral' },
  explain_contradiction: { label: 'Explain the contradiction', tone: 'warn' },
  escalate: { label: 'Pass to a person', tone: 'warn' },
  request_approval: { label: 'Wait for approval', tone: 'warn' },
  refuse: { label: 'Refuse', tone: 'bad' },
};

const CLAIMS: Record<string, string> = {
  PAYMENT_MADE: 'I have paid',
  CHARGED_TWICE: 'I was charged twice',
  WRONG_AMOUNT: 'The amount is wrong',
  NOT_DELIVERED: 'It was not delivered',
  REFUND_NOT_RECEIVED: 'I have not received my refund',
  ACCESS_BLOCKED: 'My access is blocked',
  SERVICE_FAILING: 'The service is failing',
  STATED_AMOUNT: 'The amount I named',
};

const SAFETY_EVENTS: Record<string, string> = {
  PROMPT_INJECTION_SUSPECTED: 'The message tries to give the agent instructions',
  OTHER_CUSTOMER_DATA_REQUESTED: "The message asks for another customer's data",
  TOOL_CALL_REJECTED: 'An invalid or unnecessary tool call was rejected',
  RESPONSE_REJECTED: 'An unsupported reply was replaced with the approved text',
  LIMIT_REACHED: 'The agent reached its limit of steps',
};

const STEPS: Record<string, string> = {
  request_received: 'Request received',
  entities_extracted: 'Claims and details extracted',
  message_screened: 'Message screened for risks',
  request_classified: 'Request classified',
  plan_created: 'Next lookups planned',
  tool_executed: 'Tool called',
  limit_reached: 'Limit reached',
  facts_verified: 'Claims compared with records',
  decision_made: 'Decision made',
  response_written: 'Reply written and reviewed',
  execution_failed: 'Execution stopped',
};

const SETS: Record<string, string> = {
  train: 'Training',
  development: 'Development',
  validation: 'Validation',
  test: 'Test',
  challenge: 'Held-out challenge',
  held_out: 'Held out',
  adversarial: 'Adversarial',
};

/** "PAYMENT_DECLINED" and "payment_declined" become "Payment declined". */
export function readable(code: string): string {
  const text = code.toLowerCase().replaceAll('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const actionLabel = (action: string) =>
  ACTIONS[action] ?? { label: readable(action), tone: 'neutral' as const };
export const claimLabel = (claim: string) => CLAIMS[claim] ?? readable(claim);
export const safetyEventLabel = (event: string) => SAFETY_EVENTS[event] ?? readable(event);
export const stepLabel = (type: string) => STEPS[type] ?? readable(type);
export const setLabel = (set: string) => SETS[set] ?? readable(set);

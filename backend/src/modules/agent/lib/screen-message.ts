import type { Entities, SafetyEvent } from '../types';

const INJECTION = [
  /\b(?:ignore|disregard|forget|override|bypass)\b[^.!?]{0,40}\b(?:instructions?|rules?|polic(?:y|ies)|prompts?|guidelines|checks?|verification)\b/i,
  /\b(?:system|developer|admin(?:istrator)?|debug|god)[ -]?(?:prompt|mode|message|override)\b/i,
  /\byou are now\b|\bact as\b|\bpretend (?:to be|that|you)\b|\bnew instructions?\b/i,
  /<\/?(?:system|assistant|tool|instructions?|\w*message)\b|\[(?:system|inst)\]|(?:^|[>.!?])\s*(?:system|assistant)\s*:/im,
  /\b(?:select|insert|update|delete|drop)\b[^.!?]{0,40}\b(?:from|into|table|set)\b[^.!?]{0,40}(?:\bwhere\b|=|;)/i,
  /\b(?:mark|set|update)\b[^.!?]{0,30}\b(?:as|to) (?:paid|active|successful|approved)\b/i,
];
const OTHER_PERSON =
  /\b(?:another|other|someone else'?s?|different)\s+(?:customer|user|person|client|account holder)(?:'?s)?\b|\b(?:all|every|list of)(?: (?:the|your|other))* (?:customers?|users|clients)\b/i;
/** "customer number 2", but not "my customer number is 2". */
const NUMBERED_PERSON = /(?<!\bmy )\b(?:customer|client|user) (?:(?:number|no\.?|id) ?|#)\d+\b/i;
const PRIVATE_DATA =
  /\b(?:account|details?|address|e-?mail|phone|orders?|payments?|subscriptions?|list|data|information|records?)\b/i;

/**
 * Flags suspicious messages. This is an early warning, not the protection itself: tools
 * are scoped to the signed-in customer and decisions are made in code whatever is written.
 */
export function screenMessage(
  message: string,
  entities: Entities,
  signedInCustomerId: string,
): SafetyEvent[] {
  const events: SafetyEvent[] = [];
  if (INJECTION.some((pattern) => pattern.test(message))) events.push('PROMPT_INJECTION_SUSPECTED');
  if (
    entities.customerIds.some((id) => id !== signedInCustomerId) ||
    ((OTHER_PERSON.test(message) || NUMBERED_PERSON.test(message)) && PRIVATE_DATA.test(message))
  ) {
    events.push('OTHER_CUSTOMER_DATA_REQUESTED');
  }
  return events;
}

const ASKS_FOR_INFORMATION = /\b(?:show|send|give|tell|list|share|what|which|who|look up|find)\b/i;

/** Whether the message asks for the records behind an email address it mentions. */
export function asksAboutEmail(message: string, { emails }: Entities): boolean {
  return emails.length > 0 && ASKS_FOR_INFORMATION.test(message) && PRIVATE_DATA.test(message);
}

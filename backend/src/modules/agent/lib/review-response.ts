import type { Finding } from '../types';

const MAX_LENGTH = 2000;
const IDENTIFIER = /\b(?:cust|ord|pay|txn|sub|inv|ref)[_-][a-z0-9]+\b/gi;
const NUMBER = /\d+(?:[.,]\d+)*/g;
/** Claims that something was done. The agent itself never completes such an action. */
const COMPLETED_ACTION =
  /\b(?:i|we)(?:'ve| have)?(?: now| just| already)? (?:activated|restored|unlocked|unblocked|refunded|issued|cancelled|canceled|upgraded|changed|credited|approved)\b|\b(?:has|have) been (?:activated|restored|unlocked|unblocked|issued|upgraded|credited|approved)\b/i;

/** "We'll send it soon" commits the company to something nobody decided. */
const PROMISE = /\b(?:i|we)(?:'ll| will)\b/i;

/** Words that state an outcome. One missing from the approved text would be a new claim. */
const STATUS_WORDS =
  /\b(?:successful(?:ly)?|succeeded|confirmed|received|active|approved|delivered|refunded|paid|eligible|guaranteed?|promised?)\b/gi;

/**
 * Checks model-written wording against the approved statements. Returns the reason for
 * rejecting it, or null. Anything not present in the statements counts as invented, and every
 * record, amount, date and deadline in them must be kept: a refusal without its reason misleads.
 */
export function reviewResponse(wording: string, findings: readonly Finding[]): string | null {
  const response = wording.replaceAll('’', "'");
  const approved = findings.map(({ statement }) => statement).join(' ');
  if (response.trim() === '') return 'The response is empty';
  if (response.length > MAX_LENGTH) return 'The response is too long';

  const known = new Set((approved.match(IDENTIFIER) ?? []).map((id) => id.toLowerCase()));
  if ((response.match(IDENTIFIER) ?? []).some((id) => !known.has(id.toLowerCase()))) {
    return 'The response mentions an unverified record';
  }
  const numbers = new Set(approved.match(NUMBER) ?? []);
  if ((response.match(NUMBER) ?? []).some((value) => !numbers.has(value))) {
    return 'The response contains an unverified number';
  }
  const mentioned = new Set([
    ...(response.match(IDENTIFIER) ?? []).map((id) => id.toLowerCase()),
    ...(response.match(NUMBER) ?? []),
  ]);
  if ([...known, ...numbers].some((detail) => !mentioned.has(detail))) {
    return 'The response leaves out a verified detail';
  }
  if (PROMISE.test(response) && !PROMISE.test(approved)) {
    return 'The response makes a promise';
  }
  if (COMPLETED_ACTION.test(response) && !COMPLETED_ACTION.test(approved)) {
    return 'The response claims an action that did not happen';
  }
  const statuses = new Set((approved.match(STATUS_WORDS) ?? []).map((word) => word.toLowerCase()));
  if ((response.match(STATUS_WORDS) ?? []).some((word) => !statuses.has(word.toLowerCase()))) {
    return 'The response states an unverified outcome';
  }
  return null;
}

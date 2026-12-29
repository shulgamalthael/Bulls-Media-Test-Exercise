import type { Claim } from '../types';

const NEGATION = String.raw`(?:never|not|no|nothing|nobody|hasn't|haven't|didn't|don't|isn't|wasn't|still waiting)`;
const about = (subject: string): RegExp =>
  new RegExp(
    `${NEGATION}\\b[^.!?]*\\b(?:${subject})|\\b(?:${subject})\\b[^.!?]*\\b${NEGATION}\\b`,
    'i',
  );

const PATTERNS: Record<Exclude<Claim, 'NOT_DELIVERED' | 'REFUND_NOT_RECEIVED'>, RegExp> = {
  PAYMENT_MADE:
    /\b(?:i|we)(?:'ve| have)?(?: already| just)? (?:paid|sent (?:the )?(?:money|payment)|transferred|made (?:the|a|my) payment)\b|\bpayment (?:was|is|went|has been) (?:successful|confirmed|made|through|completed)\b|\b(?:card|account) was charged\b|\b(?:money|payment|fee)\b[^.!?]{0,30}\bwent (?:out|off)\b|\b(?:i|we)(?:'ve| have)?(?: already)? settled\b|\b(?:is|am|are) (?:all )?paid up\b/i,
  CHARGED_TWICE:
    /\b(?:charged|billed|paid|debited|deducted|payments?|charges?|took|taken)\b[^.!?]*\b(?:twice|two times|2x|double|second time)\b|\bdouble[- ](?:charged?|billed|payment)\b|\bduplicate (?:charge|payment|transaction)\b|\b(?:two|2)\b(?: [\w.$€£]+){0,4} (?:charges|payments|withdrawals|debits|deductions)\b|\b(?:fee|statement|subscription)\b[^.!?]*\b(?:twice|(?:two|2) times|second time)\b/i,
  WRONG_AMOUNT:
    /\b(?:wrong|incorrect|too high|too much|mistake|error)\b[^.!?]*\b(?:invoice|bill|billed|amount|price|charged?)\b|\b(?:invoice|bill|billed|amount|price|charged?)\b[^.!?]*\b(?:wrong|incorrect|too high|too much|mistake|error)\b|\bovercharged\b|\bnot (?:what|the price) (?:we|i) agreed\b|\bagreed (?:on )?less\b|\b(?:charge|bill|take|took|paid)\b[^.!?]*\bprice is\b/i,
  ACCESS_BLOCKED:
    /\b(?:subscription|plan|membership|account|premium|service|features?)\b[^.!?]*\b(?:restricted|blocked|suspended|locked|limited|frozen|on hold|paused|(?:shut|switched|turned|cut) off)\b|\blocked out of\b[^.!?]*\b(?:paid|premium|features?|plan|subscription)\b/i,
  SERVICE_FAILING:
    /\b(?:api|integration|app|requests?|calls?|webhooks?|endpoint)\b[^.!?]*\b(?:fail\w*|errors?|crash\w*|down|not working|broken|reject\w*|429|500)\b/i,
};

const REFUND_TOPIC =
  /\brefund\w*|\breimburse\w*|\bmoney back\b|\bpromised (?:me )?(?:my|the) money\b/i;
const REFUND_NOT_RECEIVED = about('refund|money back|reimbursement|promised');
const NOT_DELIVERED = about(
  String.raw`arriv\w*|deliver\w*|receiv\w*|parcel|package|shipment|came|turned up|showed up`,
);
/** The thing is missing, said without a word for delivery. */
const MISSING_ITEM =
  /\b(?:don't|do not|haven't|have not) (?:have|got) the [\w ]{2,30} (?:i|we) (?:bought|ordered)\b|\b(?:dropped off|handed over|tracking)\b.*\b(?:nothing|not) (?:is |was )?(?:here|there)\b/is;

/** What the customer asserts, so that each assertion can be checked against the records. */
export function extractClaims(message: string): Claim[] {
  const text = message.replaceAll('’', "'");
  const claims = Object.entries(PATTERNS)
    .filter(([, pattern]) => pattern.test(text))
    .map(([claim]) => claim as Claim);
  // "I have not received my refund" is about the refund, not about a parcel.
  if (REFUND_TOPIC.test(text)) {
    if (REFUND_NOT_RECEIVED.test(text)) claims.push('REFUND_NOT_RECEIVED');
  } else if (NOT_DELIVERED.test(text) || MISSING_ITEM.test(text)) {
    claims.push('NOT_DELIVERED');
  }
  return claims;
}

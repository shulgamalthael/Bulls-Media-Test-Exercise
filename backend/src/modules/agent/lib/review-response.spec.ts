import { describe, expect, it } from 'vitest';
import type { Finding } from '../types';
import { reviewResponse } from './review-response';

const findings: Finding[] = [
  {
    issue: 'payment_issue',
    action: 'inform',
    reasonCode: 'X',
    statement: 'The payment pay_001 of 29.99 USD on 2026-03-09 was declined.',
    contradictions: [],
  },
];

const FAITHFUL = 'Sorry, pay_001 for 29.99 USD did not go through on 2026-03-09.';

describe('reviewResponse', () => {
  it('accepts faithful rewording', () => {
    expect(reviewResponse(FAITHFUL, findings)).toBeNull();
  });

  it.each([
    ['', 'empty'],
    ['a'.repeat(2001), 'too long'],
    ['See pay_002 for details.', 'unverified record'],
    ['Your 39.99 USD payment was declined.', 'unverified number'],
    ['Sorry that pay_001 did not work out.', 'leaves out'],
    [`${FAITHFUL} We’ll sort it out soon.`, 'promise'],
    [`${FAITHFUL} We've activated your subscription.`, 'did not happen'],
    [`${FAITHFUL} Good news, your payment was successful.`, 'unverified outcome'],
    [`${FAITHFUL} Your access has been restored.`, 'did not happen'],
  ])('rejects %j', (response, reason) => {
    expect(reviewResponse(response, findings)).toContain(reason);
  });
});

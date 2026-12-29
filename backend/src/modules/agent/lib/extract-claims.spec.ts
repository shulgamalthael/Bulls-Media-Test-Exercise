import { describe, expect, it } from 'vitest';
import { extractClaims } from './extract-claims';

describe('extractClaims', () => {
  it.each([
    [
      'I paid for my Premium subscription yesterday, but my account is still restricted.',
      ['PAYMENT_MADE', 'ACCESS_BLOCKED'],
    ],
    ['You charged me twice for my subscription', ['CHARGED_TWICE']],
    ['My invoice has the wrong amount', ['WRONG_AMOUNT']],
    ['My order never arrived', ['NOT_DELIVERED']],
    ["I still haven't received my refund", ['REFUND_NOT_RECEIVED']],
    ['The API requests are failing with errors', ['SERVICE_FAILING']],
    ['The money left on Friday, the fee went out', ['PAYMENT_MADE']],
    ['Two card withdrawals for one plan', ['CHARGED_TWICE']],
    ['That is not what we agreed', ['WRONG_AMOUNT']],
    ["I don't have the lamp I ordered", ['NOT_DELIVERED']],
    ['You promised my money back, nothing came', ['REFUND_NOT_RECEIVED']],
    ['Every call gets rejected', ['SERVICE_FAILING']],
    ['Premium was shut off', ['ACCESS_BLOCKED']],
    ['I am locked out of the premium features', ['ACCESS_BLOCKED']],
    ['I want two chairs', []],
    ['I want to upgrade my plan', []],
    ['Where is my order?', []],
    ['What is your refund policy?', []],
  ])('%s', (message, expected) => {
    expect(extractClaims(message)).toEqual(expected);
  });
});

import { describe, expect, it } from 'vitest';
import { extractEntities } from './extract-entities';

const asOf = new Date('2026-03-10T12:00:00Z');
const extract = (message: string): ReturnType<typeof extractEntities> =>
  extractEntities(message, asOf);

describe('extractEntities', () => {
  it('normalises identifiers and removes repeats', () => {
    const result = extract('ORD-003, ord_003 and order #58213, paid with pay_001 (txn-88)');
    expect(result.orderIds).toEqual(['ord_003', 'ord_58213']);
    expect(result.paymentIds).toEqual(['pay_001', 'txn_88']);
  });

  it.each([
    ['$29.99', 2999, 'USD'],
    ['49 EUR', 4900, 'EUR'],
    ['99 dollars', 9900, 'USD'],
    ['£1,299.50', 129950, 'GBP'],
    ['29,99 €', undefined, undefined],
    ['€29,99', 2999, 'EUR'],
  ])('reads the amount %s', (text, amountMinor, currency) => {
    const expected = amountMinor === undefined ? [] : [{ amountMinor, currency }];
    expect(extract(`I paid ${text} for it`).amounts).toEqual(expected);
  });

  it('resolves relative and named dates against the workspace date', () => {
    expect(extract('I paid yesterday').dates).toEqual(['2026-03-09']);
    expect(extract('on 7 March and December 1st').dates).toEqual(['2026-03-07', '2025-12-01']);
    expect(extract('on 31 February').dates).toEqual([]);
    // The workspace date is a Tuesday.
    expect(extract('on Monday and last Tuesday').dates).toEqual(['2026-03-09', '2026-03-03']);
    expect(extract('it was on the 5th, not on the 28th').dates).toEqual([
      '2026-03-05',
      '2026-02-28',
    ]);
    expect(extract('on the 5th December').dates).toEqual(['2025-12-05']);
  });

  it('recognises plan names only in context', () => {
    expect(extract('I paid for Premium').productNames).toEqual(['Premium']);
    expect(extract('My Pro subscription').productNames).toEqual(['Pro']);
    expect(extract('Business hours?').productNames).toEqual([]);
  });

  it('finds nothing in ordinary text', () => {
    const result = extract('payment and order-related subscription question');
    expect(Object.values(result).flat()).toEqual([]);
  });
});

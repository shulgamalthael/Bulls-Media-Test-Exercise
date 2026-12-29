import { describe, expect, it } from 'vitest';
import { POLICIES } from '../policies';
import { searchPolicies } from './search-policies';

describe('searchPolicies', () => {
  it.each([
    ['Why is my subscription still blocked?', 'subscription-restriction'],
    ['how long does a pending refund take', 'refund-processing'],
    ['API errors, is there a quota?', 'usage-quota'],
    ['parcel marked delivered but missing', 'missing-delivery'],
    ['upgrade my plan', 'plan-change'],
  ])('ranks the relevant policy first for "%s"', (query, expected) => {
    expect(searchPolicies(POLICIES, query, 3)[0]?.id).toBe(expected);
  });

  it('respects the limit', () => {
    expect(searchPolicies(POLICIES, 'refund', 2)).toHaveLength(2);
  });

  it.each(['', 'the and of', 'zebra'])('returns nothing for "%s"', (query) => {
    expect(searchPolicies(POLICIES, query, 3)).toEqual([]);
  });
});

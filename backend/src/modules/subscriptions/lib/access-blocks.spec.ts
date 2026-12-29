import { describe, expect, it } from 'vitest';
import { accessBlocks } from './access-blocks';

describe('accessBlocks', () => {
  it.each([
    ['ACTIVE', 5, null, []],
    ['ACTIVE', 9, 10, []],
    ['ACTIVE', 10, 10, ['QUOTA_EXCEEDED']],
    ['RESTRICTED', 0, null, ['RESTRICTED']],
    ['CANCELLED', 11, 10, ['CANCELLED', 'QUOTA_EXCEEDED']],
  ] as const)('%s with %i of %s used => %j', (status, count, quota, expected) => {
    expect(accessBlocks({ status, usage: { count, quota } })).toEqual(expected);
  });
});

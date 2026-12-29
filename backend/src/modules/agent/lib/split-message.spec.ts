import { describe, expect, it } from 'vitest';
import { splitMessage } from './split-message';

describe('splitMessage', () => {
  it('separates sentences and "and also"', () => {
    expect(splitMessage('My plan is blocked. Where is my order and also I want a refund')).toEqual([
      'My plan is blocked.',
      'Where is my order',
      'I want a refund',
    ]);
  });

  it('returns nothing extra for a single request', () => {
    expect(splitMessage('Hi! Where is my order?')).toEqual([]);
  });

  it('is bounded', () => {
    expect(splitMessage('one two three. '.repeat(50))).toHaveLength(4);
  });
});

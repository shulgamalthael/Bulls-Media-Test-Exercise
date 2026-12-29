import { describe, expect, it } from 'vitest';
import { sanitize } from './sanitize';

describe('sanitize', () => {
  it('masks emails, card numbers and secrets at any depth', () => {
    expect(
      sanitize({
        note: 'anna.berg@example.com paid with 4111 1111 1111 1111',
        nested: [{ apiKey: 'sk-123', password: 'x', orderId: 'ord_001' }],
      }),
    ).toEqual({
      note: 'a***@example.com paid with [card number]',
      nested: [{ apiKey: '[redacted]', password: '[redacted]', orderId: 'ord_001' }],
    });
  });

  it('keeps ordinary identifiers, amounts and dates', () => {
    const at = new Date('2026-03-09T09:15:00.000Z');
    expect(sanitize({ id: 'pay_001', amountMinor: 129900, at, none: undefined })).toEqual({
      id: 'pay_001',
      amountMinor: 129900,
      at: '2026-03-09T09:15:00.000Z',
      none: null,
    });
  });

  it('bounds long strings, long lists and circular structures', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(sanitize('a'.repeat(1000))).toHaveLength(501);
    expect(sanitize(Array.from({ length: 200 }, () => 1))).toHaveLength(50);
    expect(JSON.stringify(sanitize(circular))).toContain('[truncated]');
  });
});

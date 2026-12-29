import { describe, expect, it } from 'vitest';
import { validateArguments } from './validate-arguments';

const definition = {
  parameters: {
    orderId: { description: '', pattern: /^ord_[a-z0-9]{1,20}$/, required: true },
    note: { description: '', pattern: /^\w+$/, required: false },
  },
};

describe('validateArguments', () => {
  it('accepts valid arguments and ignores nulls', () => {
    expect(validateArguments(definition, { orderId: 'ord_1', note: null })).toEqual({
      ok: true,
      value: { orderId: 'ord_1' },
    });
  });

  it.each([
    ['a missing argument', {}, 'Missing argument: orderId'],
    ['an undeclared argument', { orderId: 'ord_1', customerId: 'cust_2' }, 'Unknown argument'],
    ['an inherited name', { orderId: 'ord_1', constructor: 'x' }, 'Unknown argument'],
    ['SQL', { orderId: "ord_1' OR 1=1" }, 'Invalid value for orderId'],
    ['a filter object', { orderId: { not: '' } }, 'Invalid value for orderId'],
  ])('rejects %s', (_name, args, error) => {
    expect(validateArguments(definition, args)).toEqual({
      ok: false,
      error: expect.stringContaining(error) as string,
    });
  });
});

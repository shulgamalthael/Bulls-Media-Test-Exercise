import { describe, expect, it } from 'vitest';
import { resolveRequestId } from './request-id';

describe('resolveRequestId', () => {
  it('keeps a well-formed caller ID', () => {
    expect(resolveRequestId('trace-1234_abcd')).toBe('trace-1234_abcd');
  });

  it.each([
    ['missing', undefined],
    ['repeated', ['trace-1234', 'trace-5678']],
    ['too short', 'abc'],
    ['too long', 'a'.repeat(65)],
    ['log injection', 'trace-1234\n{"level":"fatal"}'],
  ])('generates an ID when the header is %s', (_name, header) => {
    expect(resolveRequestId(header)).toMatch(/^req_[0-9a-f-]{36}$/);
  });
});

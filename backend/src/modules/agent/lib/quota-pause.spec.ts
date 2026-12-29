import { describe, expect, it } from 'vitest';
import { quotaPause } from './quota-pause';

const NOW = new Date('2026-12-29T16:00:00Z');
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const pause = (headers: Record<string, string>, body = '{}'): number =>
  quotaPause(new Headers(headers), body, NOW);

/** Shortened from a real answer of Google's OpenAI-compatible endpoint. */
const google = (quotaId: string, retryDelay: string): string =>
  JSON.stringify([
    {
      error: {
        code: 429,
        status: 'RESOURCE_EXHAUSTED',
        details: [
          { '@type': 'type.googleapis.com/google.rpc.Help', links: [] },
          { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId }] },
          { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay },
        ],
      },
    },
  ]);

describe('quotaPause', () => {
  it('reads the standard header', () => {
    expect(pause({ 'retry-after': '5' })).toBe(5000);
  });

  it("reads OpenRouter's reset time and ignores one that has passed", () => {
    expect(pause({ 'x-ratelimit-reset': String(NOW.getTime() + 3 * HOUR) })).toBe(3 * HOUR);
    expect(pause({ 'x-ratelimit-reset': String(NOW.getTime() - 5) })).toBe(MINUTE);
  });

  it("tells Google's minute limit from its daily one", () => {
    const perMinute = 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier';
    const perDay = 'GenerateRequestsPerDayPerProjectPerModel-FreeTier';
    expect(pause({}, google(perMinute, '4s'))).toBe(4000);
    // 16:00 UTC is 08:00 in California.
    expect(pause({}, google(perDay, '4s'))).toBe(16 * HOUR);
  });

  it('waits a minute without a usable hint, and a day at most', () => {
    expect(pause({ 'retry-after': 'soon' }, '<html>')).toBe(MINUTE);
    expect(pause({}, 'null')).toBe(MINUTE);
    expect(pause({ 'retry-after': '999999' })).toBe(24 * HOUR);
  });
});

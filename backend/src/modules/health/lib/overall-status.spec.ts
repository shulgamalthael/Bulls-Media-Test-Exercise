import { describe, expect, it } from 'vitest';
import { overallStatus } from './overall-status';

describe('overallStatus', () => {
  it.each([
    ['up', 'up', true, 'ok'],
    ['up', 'up', false, 'degraded'],
    ['up', 'down', false, 'degraded'],
    ['up', 'not_configured', false, 'degraded'],
    ['down', 'up', true, 'down'],
    ['down', 'down', false, 'down'],
  ] as const)('database %s, ml %s, model ready %s => %s', (db, ml, ready, expected) => {
    expect(overallStatus(db, ml, ready)).toBe(expected);
  });
});

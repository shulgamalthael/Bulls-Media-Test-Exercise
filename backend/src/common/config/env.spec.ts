import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { validateEnv } from './env';

const valid = { DATABASE_URL: 'postgresql://user:hunter2@localhost:5432/db' };

describe('validateEnv', () => {
  it('applies defaults when only the database URL is set', () => {
    const env = validateEnv(valid);
    expect(env.PORT).toBe(4000);
    expect(env.ML_TIMEOUT_MS).toBe(3000);
    expect(env.ML_SERVICE_URL).toBeUndefined();
  });

  it('parses numeric strings', () => {
    expect(validateEnv({ ...valid, PORT: '5050' }).PORT).toBe(5050);
  });

  it('treats an empty optional URL as not configured', () => {
    expect(validateEnv({ ...valid, ML_SERVICE_URL: '' }).ML_SERVICE_URL).toBeUndefined();
  });

  it('allows no cross-origin callers by default and parses a list', () => {
    expect(validateEnv(valid).CORS_ORIGINS).toEqual([]);
    expect(
      validateEnv({ ...valid, CORS_ORIGINS: 'https://a.example, http://localhost:3000' })
        .CORS_ORIGINS,
    ).toEqual(['https://a.example', 'http://localhost:3000']);
  });

  it.each([
    ['a missing database URL', {}, 'DATABASE_URL'],
    ['a non-numeric port', { ...valid, PORT: 'abc' }, 'PORT'],
    ['an unknown log level', { ...valid, LOG_LEVEL: 'loud' }, 'LOG_LEVEL'],
    ['a wildcard origin', { ...valid, CORS_ORIGINS: '*' }, 'CORS_ORIGINS'],
    ['a malformed ML URL', { ...valid, ML_SERVICE_URL: 'nope' }, 'ML_SERVICE_URL'],
  ])('rejects %s', (_name, raw, property) => {
    expect(() => validateEnv(raw)).toThrow(property);
  });

  it('never includes the offending value in the error', () => {
    expect(() => validateEnv({ DATABASE_URL: 'mysql://user:hunter2@host/db' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('hunter2') as string }),
    );
  });
});

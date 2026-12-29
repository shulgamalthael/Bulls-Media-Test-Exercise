import { describe, expect, it } from 'vitest';
import { withIdleLimit } from './connection-url';

describe('withIdleLimit', () => {
  it('keeps the credentials and other parameters', () => {
    expect(withIdleLimit('postgresql://u:p%40ss@host:5432/db?sslmode=require')).toBe(
      'postgresql://u:p%40ss@host:5432/db?sslmode=require&max_idle_connection_lifetime=60',
    );
  });

  it('keeps an explicit value', () => {
    const url = 'postgresql://u:p@host/db?max_idle_connection_lifetime=5';
    expect(withIdleLimit(url)).toBe(url);
  });
});

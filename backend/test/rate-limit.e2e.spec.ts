import type { INestApplication } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { get, post, startApp } from './harness';

const PATH = '/api/v1/ml/predict';
const from = (ip: string): Record<string, string> => ({ 'x-forwarded-for': ip });

/** The body is invalid on purpose: a refused request must count too, and needs no ML service. */
const send = async (app: INestApplication, ip = '203.0.113.1', path = PATH): Promise<number> =>
  (await post(app, path, {}).set(from(ip))).status;

describe('rate limiting', () => {
  it('stops one visitor across routes without affecting another, and never limits reads', async () => {
    const app = await startApp({
      ML_SERVICE_URL: '',
      RATE_LIMIT_PER_MINUTE: '2',
      TRUSTED_PROXIES: '1',
    });
    expect(await send(app)).toBe(400);
    expect(await send(app, '203.0.113.1', '/api/v1/agent/process')).toBe(400);

    const refused = await post(app, PATH, {}).set(from('203.0.113.1'));
    expect(refused.status).toBe(429);
    expect(refused.headers['retry-after']).toMatch(/^\d+$/);
    expect(refused.body).toMatchObject({
      messages: ['Too many requests. Please wait a minute and try again.'],
    });

    expect(await send(app, '203.0.113.2')).toBe(400);
    expect((await get(app, '/api/v1/scenarios').set(from('203.0.113.1'))).status).toBe(200);
  });

  it('cannot be avoided by inventing addresses when no proxy is trusted', async () => {
    const app = await startApp({
      ML_SERVICE_URL: '',
      RATE_LIMIT_PER_MINUTE: '2',
      TRUSTED_PROXIES: '0',
    });
    const statuses = [];
    for (const n of [1, 2, 3]) statuses.push(await send(app, `203.0.113.${n}`));
    expect(statuses).toEqual([400, 400, 429]);
  });

  it('limits all visitors together', async () => {
    const app = await startApp({
      ML_SERVICE_URL: '',
      RATE_LIMIT_PER_MINUTE: '1',
      TRUSTED_PROXIES: '1',
    });
    const statuses = [];
    for (const n of [1, 2, 3, 4, 5, 6]) statuses.push(await send(app, `203.0.113.${n}`));
    expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
  });
});

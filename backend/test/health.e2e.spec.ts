import { describe, expect, it } from 'vitest';
import { databaseUrl, get, startApp, startMlStub } from './harness';

describe('GET /api/v1/health', () => {
  it('is ok with a database and a trained model, and forwards the correlation ID', async () => {
    let seen: unknown;
    const url = await startMlStub((headers) => {
      seen = headers['x-request-id'];
      return { model_status: 'ready', model_version: '9.9.9' };
    });
    const target = await startApp({ ML_SERVICE_URL: url });
    const res = await get(target, '/api/v1/health').set('x-request-id', 'e2e-trace-0001');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe('e2e-trace-0001');
    expect(seen).toBe('e2e-trace-0001');
    expect(res.body).toEqual({
      status: 'ok',
      requestId: 'e2e-trace-0001',
      database: { status: 'up' },
      ml: { status: 'up', modelStatus: 'ready', modelVersion: '9.9.9' },
    });
  });

  it('is degraded when the model is not trained', async () => {
    const url = await startMlStub(() => ({ model_status: 'not_trained', model_version: null }));
    const res = await get(await startApp({ ML_SERVICE_URL: url }), '/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'degraded', ml: { modelStatus: 'not_trained' } });
  });

  it('is degraded when the ML service is not configured', async () => {
    const res = await get(await startApp({ ML_SERVICE_URL: '' }), '/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'degraded', ml: { status: 'not_configured' } });
  });

  it.each([
    ['hangs', undefined],
    ['returns an invalid body', { hello: 'world' }],
  ])('is degraded when the ML service %s', async (_name, body) => {
    const url = await startMlStub(() => body);
    const res = await get(await startApp({ ML_SERVICE_URL: url }), '/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'degraded', ml: { status: 'down' } });
  });

  it('returns 503 when the database is unreachable, without leaking connection details', async () => {
    const target = await startApp({
      DATABASE_URL: 'postgresql://someone:s3cret@127.0.0.1:1/none',
      ML_SERVICE_URL: '',
    });
    const res = await get(target, '/api/v1/health');
    process.env.DATABASE_URL = databaseUrl;
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ status: 'down', database: { status: 'down' } });
    expect(JSON.stringify(res.body)).not.toMatch(/s3cret|127\.0\.0\.1/);
  });
});

describe('GET /api/v1/health/live', () => {
  it('stays up without a database', async () => {
    const target = await startApp({
      DATABASE_URL: 'postgresql://someone:s3cret@127.0.0.1:1/none',
      ML_SERVICE_URL: '',
    });
    const res = await get(target, '/api/v1/health/live');
    process.env.DATABASE_URL = databaseUrl;
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('CORS', () => {
  it('allows only listed origins', async () => {
    const target = await startApp({ ML_SERVICE_URL: '', CORS_ORIGINS: 'https://lab.example' });
    const allowed = await get(target, '/api/v1/health/live').set('origin', 'https://lab.example');
    const denied = await get(target, '/api/v1/health/live').set('origin', 'https://evil.example');
    process.env.CORS_ORIGINS = '';
    expect(allowed.headers['access-control-allow-origin']).toBe('https://lab.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('HTTP conventions', () => {
  it('returns the standard error body for an unknown route', async () => {
    const res = await get(await startApp({ ML_SERVICE_URL: '' }), '/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ statusCode: 404, error: 'NOT_FOUND' });
    expect((res.body as { requestId: string }).requestId).toBe(res.headers['x-request-id']);
  });

  it('publishes the OpenAPI document', async () => {
    const res = await get(await startApp({ ML_SERVICE_URL: '' }), '/api/docs-json');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty(['paths', '/api/v1/health', 'get']);
  });
});

import { Server } from 'node:http';
import request from 'supertest';
import { expect, it } from 'vitest';
import { post, startApp } from './harness';

const PATH = '/api/v1/agent/process';

it('refuses an oversized body as the caller’s mistake', async () => {
  const app = await startApp({ ML_SERVICE_URL: '' });
  const res = await post(app, PATH, { customerId: 'cust_001', message: 'a'.repeat(200_000) });
  expect(res.status).toBe(413);
  expect(res.body).toMatchObject({ messages: ['The request body is too large'] });
});

it('keeps the correlation ID when the body is not valid JSON', async () => {
  const app = await startApp({ ML_SERVICE_URL: '' });
  const res = await request(app.getHttpServer() as Server)
    .post(PATH)
    .set({ 'content-type': 'application/json', 'x-request-id': 'e2e-trace-0002' })
    .send('{bad json');
  expect(res.status).toBe(400);
  expect(res.body).toMatchObject({ requestId: 'e2e-trace-0002' });
  expect(res.headers['x-request-id']).toBe('e2e-trace-0002');
});

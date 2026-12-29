import { describe, expect, it } from 'vitest';
import { get, post, startApp, startMlStub } from './harness';

const prediction = {
  intent: 'refund_status',
  confidence: 0.4,
  low_confidence: true,
  alternatives: [],
  model_version: '9.9.9',
};

describe('POST /api/v1/ml/predict', () => {
  it('returns the mapped prediction', async () => {
    const url = await startMlStub(() => prediction);
    const target = await startApp({ ML_SERVICE_URL: url });
    const res = await post(target, '/api/v1/ml/predict', { text: 'where is my refund' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      intent: 'refund_status',
      confidence: 0.4,
      lowConfidence: true,
      alternatives: [],
      modelVersion: '9.9.9',
    });
  });

  it.each([
    ['blank text', { text: '   ' }],
    ['oversized text', { text: 'a'.repeat(2001) }],
    ['a non-string', { text: 5 }],
    ['unknown fields', { text: 'hi', admin: true }],
  ])('rejects %s before calling the ML service', async (_name, body) => {
    let called = false;
    const url = await startMlStub(() => {
      called = true;
      return prediction;
    });
    const res = await post(await startApp({ ML_SERVICE_URL: url }), '/api/v1/ml/predict', body);
    expect(res.status).toBe(400);
    expect(called).toBe(false);
  });

  it.each([
    ['hangs', undefined],
    ['returns an impossible confidence', { ...prediction, confidence: 7 }],
  ])('returns 503 when the ML service %s', async (_name, body) => {
    const url = await startMlStub(() => body);
    const target = await startApp({ ML_SERVICE_URL: url });
    const res = await post(target, '/api/v1/ml/predict', { text: 'where is my refund' });
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ messages: ['The ML model is currently unavailable'] });
  });
});

describe('GET /api/v1/ml/model', () => {
  it('returns metadata and metrics', async () => {
    const info = { metadata: { model_version: '9.9.9' }, metrics: null };
    const url = await startMlStub((_headers, path) => (path === '/model' ? info : {}));
    const res = await get(await startApp({ ML_SERVICE_URL: url }), '/api/v1/ml/model');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(info);
  });
});

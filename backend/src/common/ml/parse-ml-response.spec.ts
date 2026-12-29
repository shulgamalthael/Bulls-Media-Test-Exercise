import { describe, expect, it } from 'vitest';
import { parseMlHealth, parseModelInfo, parsePrediction } from './parse-ml-response';

const prediction = {
  intent: 'refund_status',
  confidence: 0.8,
  low_confidence: false,
  alternatives: [{ intent: 'refund_request', confidence: 0.1 }],
  model_version: '1.0.0',
};

describe('parseMlHealth', () => {
  it('accepts a trained and an untrained model', () => {
    expect(parseMlHealth({ model_status: 'ready', model_version: '1.0.0' }).modelStatus).toBe(
      'ready',
    );
    expect(parseMlHealth({ model_status: 'not_trained', model_version: null }).modelVersion).toBe(
      null,
    );
  });

  it.each([
    [null],
    ['ok'],
    [{}],
    [{ model_status: 'ready', model_version: null }],
    [{ model_status: 'surprise', model_version: '1' }],
  ])('rejects %j', (body) => {
    expect(() => parseMlHealth(body)).toThrow('unexpected health response');
  });
});

describe('parsePrediction', () => {
  it('maps a valid prediction', () => {
    expect(parsePrediction(prediction)).toEqual({
      intent: 'refund_status',
      confidence: 0.8,
      lowConfidence: false,
      alternatives: [{ intent: 'refund_request', confidence: 0.1 }],
      modelVersion: '1.0.0',
    });
  });

  it.each([
    ['confidence above one', { ...prediction, confidence: 1.2 }],
    ['non-finite confidence', { ...prediction, confidence: NaN }],
    ['an empty intent', { ...prediction, intent: '' }],
    ['no low-confidence flag', { ...prediction, low_confidence: undefined }],
    ['a malformed alternative', { ...prediction, alternatives: [{ intent: 'x' }] }],
  ])('rejects %s', (_name, body) => {
    expect(() => parsePrediction(body)).toThrow('unexpected prediction');
  });
});

describe('parseModelInfo', () => {
  it('allows an unevaluated model but not missing metadata', () => {
    expect(parseModelInfo({ metadata: { a: 1 }, metrics: null }).metrics).toBeNull();
    expect(() => parseModelInfo({ metrics: null })).toThrow('unexpected model description');
  });
});

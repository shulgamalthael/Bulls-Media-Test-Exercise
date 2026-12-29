import type { IntentPrediction, MlHealth, MlModelInfo } from './ml-client';

// The ML service is a separate process, so its output is validated rather than trusted.

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isProbability = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= 1;

const isScoredIntent = (value: unknown): value is { intent: string; confidence: number } =>
  isObject(value) &&
  typeof value.intent === 'string' &&
  value.intent !== '' &&
  isProbability(value.confidence);

export function parseMlHealth(body: unknown): MlHealth {
  if (isObject(body)) {
    const { model_status: status, model_version: version } = body;
    if (status === 'ready' && typeof version === 'string') {
      return { modelStatus: status, modelVersion: version };
    }
    if (status === 'not_trained' && version === null) {
      return { modelStatus: status, modelVersion: version };
    }
  }
  throw new Error('ML service returned an unexpected health response');
}

export function parsePrediction(body: unknown): IntentPrediction {
  if (isObject(body)) {
    const { low_confidence: lowConfidence, model_version: modelVersion, alternatives } = body;
    if (
      isScoredIntent(body) &&
      typeof lowConfidence === 'boolean' &&
      typeof modelVersion === 'string' &&
      Array.isArray(alternatives) &&
      alternatives.every(isScoredIntent)
    ) {
      const { intent, confidence } = body;
      return { intent, confidence, lowConfidence, alternatives, modelVersion };
    }
  }
  throw new Error('ML service returned an unexpected prediction');
}

export function parseModelInfo(body: unknown): MlModelInfo {
  if (isObject(body) && isObject(body.metadata)) {
    const { metadata, metrics } = body;
    if (metrics === null || isObject(metrics)) return { metadata, metrics };
  }
  throw new Error('ML service returned an unexpected model description');
}

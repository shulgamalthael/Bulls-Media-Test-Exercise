import { describe, expect, it } from 'vitest';
import type { IntentPrediction } from '../../../common/ml/ml-client';
import { acceptIntents } from './accept-intents';

const predict = (intent: string, confidence: number): IntentPrediction => ({
  intent,
  confidence,
  lowConfidence: confidence < 0.75,
  alternatives: [],
  modelVersion: '1',
});

describe('acceptIntents', () => {
  it('needs strong evidence for a second request in an understood message', () => {
    const whole = predict('refund_status', 1);
    expect(
      acceptIntents(whole, [predict('refund_status', 0.8), predict('delivery_problem', 0.8)]),
    ).toEqual({ intents: ['refund_status', 'refund_status'], uncertainSegments: [1] });
    expect(acceptIntents(whole, [predict('order_status', 0.95)]).intents).toEqual([
      'refund_status',
      'order_status',
    ]);
  });

  it('relies on the parts when the whole is unclear', () => {
    expect(
      acceptIntents(predict('general_inquiry', 0.4), [
        predict('order_status', 0.8),
        predict('refund_status', 0.5),
      ]),
    ).toEqual({ intents: ['order_status'], uncertainSegments: [1] });
  });

  it('does not let a closing thank-you hide a request that was not understood', () => {
    expect(
      acceptIntents(predict('order_status', 0.3), [
        predict('order_status', 0.3),
        predict('small_talk', 0.99),
      ]),
    ).toEqual({ intents: [], uncertainSegments: [0] });
  });
});

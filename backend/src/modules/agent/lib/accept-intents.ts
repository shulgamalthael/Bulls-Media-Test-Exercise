import type { IntentPrediction } from '../../../common/ml/ml-client';

/** A fragment lacks context, so it needs more evidence to add a request to an understood message. */
const FRAGMENT_CONFIDENCE = 0.9;

export interface AcceptedIntents {
  intents: string[];
  /** Positions of the fragments whose prediction was not trusted. */
  uncertainSegments: number[];
}

/** Decides which predictions to act on, for the whole message and for its parts. */
export function acceptIntents(
  whole: IntentPrediction,
  segments: readonly IntentPrediction[],
): AcceptedIntents {
  const isAccepted = ({ intent, confidence, lowConfidence }: IntentPrediction): boolean =>
    !lowConfidence &&
    (whole.lowConfidence || intent === whole.intent || confidence >= FRAGMENT_CONFIDENCE);
  return {
    intents: [whole, ...segments].filter(isAccepted).map(({ intent }) => intent),
    uncertainSegments: segments.flatMap((segment, index) => (isAccepted(segment) ? [] : [index])),
  };
}

export type MlModelStatus = 'ready' | 'not_trained';

export interface MlHealth {
  modelStatus: MlModelStatus;
  modelVersion: string | null;
}

export interface IntentPrediction {
  intent: string;
  confidence: number;
  lowConfidence: boolean;
  alternatives: { intent: string; confidence: number }[];
  modelVersion: string;
}

export interface MlModelInfo {
  metadata: Record<string, unknown>;
  /** Null when the model has not been evaluated. */
  metrics: Record<string, unknown> | null;
}

/** Boundary to the Python ML service. Every method except isConfigured rejects if the service is unavailable, slow or invalid. */
export abstract class MlClient {
  /** Never throws. */
  abstract isConfigured(): boolean;

  abstract getHealth(requestId: string): Promise<MlHealth>;

  abstract getModel(requestId: string): Promise<MlModelInfo>;

  abstract predict(text: string, requestId: string): Promise<IntentPrediction>;
}

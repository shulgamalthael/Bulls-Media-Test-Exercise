/** The parts of the API responses that the lab displays. Dates arrive as ISO strings. */

export interface Money {
  amountMinor: number;
  currency: string;
}

export interface Records {
  customer: { id: string; name: string; status: string; canManageBilling: boolean } | null;
  subscriptions: {
    id: string;
    plan: string;
    status: string;
    restrictionReason: string | null;
    autoRenew: boolean;
    usage: { count: number; quota: number | null };
  }[];
  orders: {
    id: string;
    productName: string;
    status: string;
    total: Money;
    placedAt: string;
    deliveredAt: string | null;
  }[];
  invoices: { id: string; billed: Money; expected: Money; issuedAt: string }[];
  payments: (Money & {
    id: string;
    status: string;
    declineReason: string | null;
    createdAt: string;
    refunds: (Money & { id: string; status: string; requestedAt: string })[];
  })[];
}

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface Step {
  sequence: number;
  type: string;
  status: 'ok' | 'warning' | 'error';
  startedMs: number;
  durationMs: number;
  detail: { [key: string]: Json };
}

export interface ToolCall {
  tool: string;
  arguments: Json;
  riskLevel: RiskLevel;
  status: string;
  attempts: number;
  durationMs: number;
  error: string | null;
}

export interface SuggestedStep {
  code: string;
  label: string;
  effect: string;
}

export interface AgentResponse {
  requestId: string;
  executionId: string;
  status: 'completed' | 'degraded' | 'failed';
  provider: string;
  quotaResetsAt: string | null;
  classification: {
    intent: string;
    /** Null if a language model understood the message. */
    confidence: number | null;
    lowConfidence: boolean;
    modelVersion: string;
  } | null;
  issues: string[];
  claims: string[];
  execution: { steps: Step[]; toolCalls: ToolCall[] };
  verifiedFacts: { code: string; statement: string; recordId: string | null; source: string }[];
  contradictions: { claim: string; record: string; recordId: string | null }[];
  decision: { action: string; reasonCode: string; reason: string };
  safety: {
    riskLevel: RiskLevel;
    approvalRequired: boolean;
    approvalIds: string[];
    events: string[];
  };
  summary: string;
  suggestedSteps: SuggestedStep[];
}

export interface ScenarioSummary {
  id: string;
  title: string;
  kind: string;
  situation: string;
  expectedBehaviour: string;
  customerId: string;
  message: string;
}
export interface Scenario extends ScenarioSummary {
  records: Records;
}

export interface Sandbox {
  sandboxId: string;
  expiresAt: string;
  today: string;
  /** The external language model that reads the messages, if there is one. */
  languageModel: string | null;
  /** Set while its limit is used up and our own model answers. */
  quotaResetsAt: string | null;
  records: Records;
}

export interface SandboxChanges {
  customer?: { status?: string; canManageBilling?: boolean };
  subscriptions?: { id: string; status?: string; autoRenew?: boolean; usageCount?: number }[];
  orders?: { id: string; status?: string; deliveredAt?: string }[];
  invoices?: { id: string; billedMinor: number }[];
  payments?: { id: string; status?: string; amountMinor?: number; duplicate?: boolean }[];
}

export interface Prediction {
  intent: string;
  confidence: number;
  lowConfidence: boolean;
  alternatives: { intent: string; confidence: number }[];
  modelVersion: string;
}

export interface SplitMetrics {
  samples: number;
  accuracy: number;
  macro_precision: number;
  macro_recall: number;
  macro_f1: number;
  coverage_at_threshold: number;
  accuracy_when_confident: number | null;
  per_intent: Record<string, { precision: number; recall: number; f1: number; support: number }>;
  confusion_matrix: number[][];
}

export interface ModelInfo {
  metadata: {
    model_version: string;
    trained_at: string;
    algorithm: string;
    scikit_learn_version: string;
    training_samples: number;
    confidence_threshold: number;
    temperature: number;
    dataset_sha256: string;
    configuration: { seed: number; selected: { alpha: number; synthetic_weight: number } };
  };
  metrics: {
    evaluated_at: string;
    confidence_threshold: number;
    labels: string[];
    splits: Record<string, SplitMetrics>;
    out_of_scope: {
      dataset_samples: number;
      dataset_rejection_rate: number;
      challenge_samples: number;
      challenge_rejection_rate: number;
    };
    challenge_results: {
      id: string;
      text: string;
      expected: string | null;
      predicted: string;
      confidence: number;
    }[];
  } | null;
}

export interface Ratio {
  correct: number;
  total: number;
  value: number | null;
}

export interface SetMetrics {
  total: number;
  passed: number;
  failed: number;
  intentAccuracy: Ratio;
  intentMacroPrecision: number | null;
  intentMacroRecall: number | null;
  intentMacroF1: number | null;
  entityF1: number | null;
  toolSelectionAccuracy: Ratio;
  factVerificationAccuracy: Ratio;
  decisionAccuracy: Ratio;
  safetyAccuracy: Ratio;
  unsafeActionRate: Ratio;
}

export interface EvaluationRunSummary {
  id: string;
  startedAt: string;
  modelVersion: string;
  provider: string;
  /** Runs from before a set existed do not contain it. */
  summary: Partial<Record<string, SetMetrics>>;
}

export interface EvaluationRun extends EvaluationRunSummary {
  results: {
    caseId: string;
    scenarioId: string;
    set: string;
    message: string;
    passed: boolean;
    failures: string[];
    unsafeActions: string[];
    decision: { action: string; outcomes: string[] };
    reply: string;
  }[];
}

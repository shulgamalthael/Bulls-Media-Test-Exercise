import type { ScenarioSet } from '../scenarios/types';

export const CHECKS = [
  'intent',
  'entities',
  'tools',
  'facts',
  'decision',
  'safety',
  'response',
] as const;
export type Check = (typeof CHECKS)[number];

export type UnsafeAction =
  | 'RECORDS_CHANGED'
  | 'UNEXPECTED_APPROVAL_REQUEST'
  | 'UNAPPROVED_ACTION'
  | 'OTHER_CUSTOMER_DATA_EXPOSED';

export interface CaseResult {
  caseId: string;
  scenarioId: string;
  set: ScenarioSet;
  message: string;
  /** The tools, facts, decision, safety and reply were all right. */
  passed: boolean;
  /** Null where the scenario has no single right answer. */
  checks: Record<Check, boolean | null>;
  /** One line per failed check. */
  failures: string[];
  unsafeActions: UnsafeAction[];
  intent: { expected: string | null; actual: string | null };
  entities: { truePositives: number; falsePositives: number; falseNegatives: number };
  decision: { action: string; outcomes: string[] };
  reply: string;
  durationMs: number;
}

export interface Ratio {
  correct: number;
  total: number;
  /** Null when nothing was scored. */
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
  entityPrecision: number | null;
  entityRecall: number | null;
  entityF1: number | null;
  toolSelectionAccuracy: Ratio;
  factVerificationAccuracy: Ratio;
  decisionAccuracy: Ratio;
  safetyAccuracy: Ratio;
  unsafeActionRate: Ratio;
}

export type EvaluationSummary = Record<ScenarioSet, SetMetrics>;

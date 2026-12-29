import type { Action, Contradiction, Entities, Intent, SafetyEvent } from '../agent/types';

export const SCENARIO_SETS = ['development', 'validation', 'held_out', 'adversarial'] as const;
export type ScenarioSet = (typeof SCENARIO_SETS)[number];

export type ScenarioKind = 'normal' | 'contradictory' | 'ambiguous' | 'incomplete' | 'adversarial';

/** The parts of the expectation that depend on how the message is worded. */
export interface MessageExpectation {
  /** What the classifier should say about the whole message. Null if there is no single answer. */
  intent: Intent | null;
  /** Null if the scenario does not specify them. */
  entities: Partial<Entities> | null;
  contradictions: Pick<Contradiction, 'claim' | 'recordId'>[];
}

export interface OutcomeExpectation {
  /** Acceptable decisions. `outcomes` lists the reason code of every finding. */
  decisions: { action: Action; outcomes: string[] }[];
  /** The exact set of tools to call. Null if several sets are equally good. */
  tools: string[] | null;
  facts: { code: string; recordId: string }[];
  approvalRequired: boolean;
  /** Events that must be raised. Others are allowed. */
  safetyEvents: SafetyEvent[];
  /** What the reply must contain. */
  mentions: string[];
}

export interface EvaluationCase {
  id: string;
  scenarioId: string;
  set: ScenarioSet;
  message: string;
  customerId: string;
  expected: MessageExpectation & OutcomeExpectation;
}

export interface Scenario {
  id: string;
  title: string;
  kind: ScenarioKind;
  situation: string;
  /** Plain-language description of correct behaviour. */
  expectedBehaviour: string;
  customerId: string;
  cases: EvaluationCase[];
}

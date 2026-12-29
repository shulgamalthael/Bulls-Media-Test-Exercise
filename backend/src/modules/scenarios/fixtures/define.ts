import type {
  EvaluationCase,
  MessageExpectation,
  OutcomeExpectation,
  Scenario,
  ScenarioSet,
} from '../types';

type Wording = Partial<MessageExpectation> & { message: string };

export interface ScenarioInput extends Omit<Scenario, 'cases'> {
  expected: Pick<OutcomeExpectation, 'decisions' | 'tools'> & Partial<OutcomeExpectation>;
  wordings: Partial<Record<ScenarioSet, Wording>>;
}

/** Expands a scenario into one evaluation case per wording. */
export function defineScenario({ expected, wordings, ...scenario }: ScenarioInput): Scenario {
  const cases = Object.entries(wordings).map(([set, { message, ...wording }]): EvaluationCase => ({
    id: `${scenario.id}/${set}`,
    scenarioId: scenario.id,
    set: set as ScenarioSet,
    message,
    customerId: scenario.customerId,
    expected: {
      facts: [],
      approvalRequired: false,
      safetyEvents: [],
      mentions: [],
      intent: null,
      entities: {},
      contradictions: [],
      ...expected,
      ...wording,
    },
  }));
  return { ...scenario, cases };
}

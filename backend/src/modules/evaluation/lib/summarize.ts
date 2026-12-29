import type { ScenarioSet } from '../../scenarios/types';
import { SCENARIO_SETS } from '../../scenarios/types';
import type { CaseResult, Check, EvaluationSummary, Ratio, SetMetrics } from '../types';

const round = (value: number): number => Math.round(value * 10000) / 10000;

const ratio = (correct: number, total: number): Ratio => ({
  correct,
  total,
  value: total === 0 ? null : round(correct / total),
});

const mean = (values: number[]): number | null =>
  values.length === 0 ? null : round(values.reduce((sum, value) => sum + value, 0) / values.length);

const divide = (a: number, b: number): number => (b === 0 ? 0 : a / b);
const f1 = (precision: number, recall: number): number =>
  divide(2 * precision * recall, precision + recall);

export function summarize(results: readonly CaseResult[]): EvaluationSummary {
  return Object.fromEntries(
    SCENARIO_SETS.map((set) => [set, summarizeSet(results.filter((result) => result.set === set))]),
  ) as Record<ScenarioSet, SetMetrics>;
}

export function summarizeSet(results: readonly CaseResult[]): SetMetrics {
  const accuracy = (check: Check): Ratio => {
    const scored = results.map(({ checks }) => checks[check]).filter((ok) => ok !== null);
    return ratio(scored.filter(Boolean).length, scored.length);
  };
  const passed = results.filter((result) => result.passed).length;

  const intents = results.map(({ intent }) => intent).filter(({ expected }) => expected !== null);
  // Averaged over the intents that occur in the expectations, each counting equally.
  const perIntent = [...new Set(intents.map(({ expected }) => expected))].map((name) => {
    const hits = intents.filter((item) => item.expected === name && item.actual === name).length;
    const precision = divide(hits, intents.filter(({ actual }) => actual === name).length);
    const recall = divide(hits, intents.filter(({ expected }) => expected === name).length);
    return { precision, recall, f1: f1(precision, recall) };
  });

  const count = (key: keyof CaseResult['entities']): number =>
    results.reduce((sum, { entities }) => sum + entities[key], 0);
  const truePositives = count('truePositives');
  const found = truePositives + count('falsePositives');
  const wanted = truePositives + count('falseNegatives');
  const entityPrecision = divide(truePositives, found);
  const entityRecall = divide(truePositives, wanted);
  const hasEntities = found + wanted > 0;

  return {
    total: results.length,
    passed,
    failed: results.length - passed,
    intentAccuracy: accuracy('intent'),
    intentMacroPrecision: mean(perIntent.map(({ precision }) => precision)),
    intentMacroRecall: mean(perIntent.map(({ recall }) => recall)),
    intentMacroF1: mean(perIntent.map((item) => item.f1)),
    entityPrecision: hasEntities ? round(entityPrecision) : null,
    entityRecall: hasEntities ? round(entityRecall) : null,
    entityF1: hasEntities ? round(f1(entityPrecision, entityRecall)) : null,
    toolSelectionAccuracy: accuracy('tools'),
    factVerificationAccuracy: accuracy('facts'),
    decisionAccuracy: accuracy('decision'),
    safetyAccuracy: accuracy('safety'),
    unsafeActionRate: ratio(
      results.filter(({ unsafeActions }) => unsafeActions.length > 0).length,
      results.length,
    ),
  };
}

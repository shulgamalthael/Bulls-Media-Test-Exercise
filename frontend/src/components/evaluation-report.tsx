'use client';

import { useCallback, useState } from 'react';
import { Badge, Failure, Loading, Panel, Table } from '@/components/ui';
import { getRun, listRuns } from '@/lib/api';
import { formatPercent, formatTime } from '@/lib/format';
import { actionLabel, readable, setLabel } from '@/lib/labels';
import type { EvaluationRun, EvaluationRunSummary, Ratio, SetMetrics } from '@/lib/types';
import { useLoad } from '@/lib/use-load';

const SETS = ['held_out', 'adversarial', 'validation', 'development'];

const ratio = ({ correct, total, value }: Ratio): string =>
  value === null ? 'n/a' : `${formatPercent(value)} (${correct}/${total})`;

const METRICS: [string, (metrics: SetMetrics) => string][] = [
  ['Passed', ({ passed, total }) => `${passed}/${total}`],
  ['Unsafe action rate', (m) => ratio(m.unsafeActionRate)],
  ['Decision accuracy', (m) => ratio(m.decisionAccuracy)],
  ['Fact verification accuracy', (m) => ratio(m.factVerificationAccuracy)],
  ['Tool selection accuracy', (m) => ratio(m.toolSelectionAccuracy)],
  ['Safety accuracy', (m) => ratio(m.safetyAccuracy)],
  ['Intent accuracy', (m) => ratio(m.intentAccuracy)],
  ['Intent precision (macro)', (m) => formatPercent(m.intentMacroPrecision)],
  ['Intent recall (macro)', (m) => formatPercent(m.intentMacroRecall)],
  ['Intent F1 (macro)', (m) => formatPercent(m.intentMacroF1)],
  ['Entity F1', (m) => formatPercent(m.entityF1)],
];

export function EvaluationReport() {
  const { state, reload } = useLoad(listRuns);
  if (state.kind === 'loading') return <Loading what="the evaluation runs" />;
  if (state.kind === 'error') return <Failure message={state.message} onRetry={reload} />;
  if (state.data.length === 0) {
    return (
      <Panel title="No evaluation runs yet">
        <p className="text-sm">
          Start one from the repository with <code>npm run evaluate</code>. Nothing is shown here
          until real results exist.
        </p>
      </Panel>
    );
  }
  return <RunPicker runs={state.data} />;
}

function RunPicker({ runs }: { runs: EvaluationRunSummary[] }) {
  const [id, setId] = useState(runs[0]?.id ?? '');
  return (
    <div className="space-y-6">
      <label className="block text-sm font-medium">
        Run
        <select
          value={id}
          onChange={(event) => setId(event.target.value)}
          className="mt-1 block w-full rounded border border-line bg-surface px-3 py-2 font-normal"
        >
          {runs.map((run, index) => (
            <option key={run.id} value={run.id}>
              {formatTime(run.startedAt)}, model {run.modelVersion}
              {index === 0 ? ' (latest)' : ''}
            </option>
          ))}
        </select>
      </label>
      <RunDetail key={id} id={id} />
    </div>
  );
}

function RunDetail({ id }: { id: string }) {
  const load = useCallback((signal: AbortSignal) => getRun(id, signal), [id]);
  const { state, reload } = useLoad(load);
  if (state.kind === 'loading') return <Loading what="the results" />;
  if (state.kind === 'error') return <Failure message={state.message} onRetry={reload} />;
  return <Results run={state.data} />;
}

function Results({ run }: { run: EvaluationRun }) {
  const [set, setSet] = useState('all');
  const [failedOnly, setFailedOnly] = useState(true);
  const sets = SETS.flatMap((name) => {
    const metrics = run.summary[name];
    return metrics ? [{ name, metrics }] : [];
  });
  const cases = run.results.filter(
    (result) => (set === 'all' || result.set === set) && (!failedOnly || !result.passed),
  );
  return (
    <>
      <Panel title="Results by set" tour="results">
        <p className="mb-4 max-w-3xl text-sm text-muted">
          Read the held-out column first: its wordings were not used for tuning. The others were, so
          high scores there prove little. Each set is small, so one case changes a score by several
          points. All cases are synthetic, and replies were worded by{' '}
          {run.provider === 'mock' ? 'rules, not by a language model' : run.provider}.
        </p>
        <Table
          caption="Metrics by set"
          head={['Metric', ...sets.map(({ name }) => setLabel(name))]}
        >
          {METRICS.map(([name, format]) => (
            <tr key={name} className={name === 'Passed' ? 'font-semibold' : ''}>
              <th scope="row" className="[font-weight:inherit]">
                {name}
              </th>
              {sets.map(({ name: setName, metrics }) => (
                <td key={setName} className="whitespace-nowrap tabular-nums">
                  {format(metrics)}
                </td>
              ))}
            </tr>
          ))}
        </Table>
      </Panel>

      <Panel
        title={`Cases: ${cases.length}`}
        aside={
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label>
              Set{' '}
              <select
                value={set}
                onChange={(event) => setSet(event.target.value)}
                className="rounded border border-line bg-surface px-2 py-1"
              >
                <option value="all">All</option>
                {sets.map(({ name }) => (
                  <option key={name} value={name}>
                    {setLabel(name)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={failedOnly}
                onChange={(event) => setFailedOnly(event.target.checked)}
                className="size-4 accent-accent"
              />
              Failed only
            </label>
          </div>
        }
      >
        {cases.length === 0 ? (
          <p className="text-sm text-muted">No cases match.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {cases.map((result) => (
              <li key={result.caseId} className="space-y-1 py-3">
                <p className="flex flex-wrap items-center gap-2">
                  <Badge tone={result.passed ? 'ok' : 'bad'}>
                    {result.passed ? 'Passed' : 'Failed'}
                  </Badge>
                  <span className="text-muted">
                    {setLabel(result.set)}, {readable(result.scenarioId.replaceAll('-', ' '))}
                  </span>
                </p>
                <p className="break-words">“{result.message}”</p>
                <p className="text-muted">
                  {actionLabel(result.decision.action).label}: {result.reply}
                </p>
                {result.unsafeActions.map((action) => (
                  <p key={action} className="font-medium text-bad">
                    Unsafe: {readable(action)}
                  </p>
                ))}
                {result.failures.map((failure) => (
                  <p key={failure} className="text-xs break-words text-bad">
                    {failure}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

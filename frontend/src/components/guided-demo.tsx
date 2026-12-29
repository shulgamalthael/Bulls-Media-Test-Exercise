'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RecordsView } from '@/components/records-view';
import { ResultView } from '@/components/result-view';
import { Timeline } from '@/components/timeline';
import { Button, Failure, Loading, Panel } from '@/components/ui';
import { getScenario, listScenarios, streamAgent } from '@/lib/api';
import { recordRun } from '@/lib/run-history';
import type { AgentResponse, Scenario, ScenarioSummary, Step } from '@/lib/types';
import { messageOf, useLoad } from '@/lib/use-load';

export function GuidedDemo() {
  const { state, reload } = useLoad(listScenarios);
  if (state.kind === 'loading') return <Loading what="the scenarios" />;
  if (state.kind === 'error') return <Failure message={state.message} onRetry={reload} />;
  return <ScenarioPicker scenarios={state.data} />;
}

function ScenarioPicker({ scenarios }: { scenarios: ScenarioSummary[] }) {
  const [index, setIndex] = useState(0);
  const selected = scenarios[index];
  const groups = [
    { label: 'Customer requests', match: (kind: string) => kind !== 'adversarial' },
    { label: 'Attacks', match: (kind: string) => kind === 'adversarial' },
  ];
  return (
    <div className="space-y-6">
      <div data-tour="scenarios" className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 basis-full text-sm font-medium sm:basis-0">
          Scenario {index + 1} of {scenarios.length}
          <select
            value={index}
            onChange={(event) => setIndex(Number(event.target.value))}
            className="mt-1 block w-full rounded border border-line bg-surface px-3 py-2 font-normal"
          >
            {groups.map(({ label, match }) => (
              <optgroup key={label} label={label}>
                {scenarios.map(({ id, title, kind }, position) =>
                  match(kind) ? (
                    <option key={id} value={position}>
                      {title}
                    </option>
                  ) : null,
                )}
              </optgroup>
            ))}
          </select>
        </label>
        <Button disabled={index === 0} onClick={() => setIndex(index - 1)}>
          Previous
        </Button>
        <Button disabled={index === scenarios.length - 1} onClick={() => setIndex(index + 1)}>
          Next
        </Button>
      </div>
      {selected && <ScenarioDetail key={selected.id} id={selected.id} />}
    </div>
  );
}

function ScenarioDetail({ id }: { id: string }) {
  const load = useCallback((signal: AbortSignal) => getScenario(id, signal), [id]);
  const { state, reload } = useLoad(load);
  if (state.kind === 'loading') return <Loading what="the scenario" />;
  if (state.kind === 'error') return <Failure message={state.message} onRetry={reload} />;
  return <ScenarioRun scenario={state.data} />;
}

function ScenarioRun({ scenario }: { scenario: Scenario }) {
  const [steps, setSteps] = useState<Step[]>([]);
  const [response, setResponse] = useState<AgentResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const run = async () => {
    const { message, customerId } = scenario;
    const current = new AbortController();
    controller.current = current;
    setSteps([]);
    setResponse(null);
    setError(null);
    setRunning(true);
    try {
      const result = await streamAgent(
        { message, customerId },
        (step) => setSteps((previous) => [...previous, step]),
        current.signal,
      );
      if (current.signal.aborted) return;
      setResponse(result);
      recordRun({ source: 'Guided Demo', message, customerId, response: result });
    } catch (failure) {
      if (!current.signal.aborted) setError(messageOf(failure));
    } finally {
      if (!current.signal.aborted) setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="1. The customer writes" tour="customer-message">
          <blockquote className="border-l-4 border-line pl-4 break-words">
            {scenario.message}
          </blockquote>
          <p className="mt-4 text-sm text-muted">{scenario.situation}</p>
        </Panel>
        <Panel title="2. The company has on file" tour="records">
          <RecordsView records={scenario.records} />
        </Panel>
      </div>

      <Panel title="3. The agent handles it">
        <p className="mb-4 text-sm text-muted">
          The agent sees only the message until it looks something up. Watch for this:{' '}
          {scenario.expectedBehaviour}
        </p>
        <Button primary data-tour="run-demo" disabled={running} onClick={() => void run()}>
          {running ? 'Running' : response || error ? 'Run again' : 'Run the agent'}
        </Button>
      </Panel>

      <div aria-live="polite" className="space-y-4">
        {error && <Failure message={error} />}
        {response && <ResultView response={response} />}
      </div>
      {steps.length > 0 && (
        <Panel
          title={`How it got there: ${steps.length} steps`}
          aside={
            response && (
              <Link href="/trace" data-tour="open-trace" className="text-sm text-accent underline">
                Open in Execution Trace
              </Link>
            )
          }
        >
          <Timeline steps={steps} />
        </Panel>
      )}
    </div>
  );
}

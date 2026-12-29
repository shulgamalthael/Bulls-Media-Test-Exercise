'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ResultView } from '@/components/result-view';
import { Timeline } from '@/components/timeline';
import { Badge, Panel, Table } from '@/components/ui';
import { formatPercent, formatTime } from '@/lib/format';
import { readable, type Tone } from '@/lib/labels';
import { useRecordedRuns } from '@/lib/run-history';

const RISK: Record<string, Tone> = { LOW: 'ok', MEDIUM: 'warn', HIGH: 'bad' };

export function TraceExplorer() {
  const runs = useRecordedRuns();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const run = runs.find(({ response }) => response.executionId === selectedId) ?? runs[0];
  if (!run) {
    return (
      <Panel title="No runs yet">
        <p className="text-sm">
          Run a scenario in the{' '}
          <Link href="/demo" className="text-accent underline">
            Guided Demo
          </Link>{' '}
          or the{' '}
          <Link href="/sandbox" className="text-accent underline">
            Sandbox
          </Link>
          , then come back. Runs are kept in this browser tab only.
        </p>
      </Panel>
    );
  }
  const { response } = run;
  const { classification, execution } = response;
  const lastStep = execution.steps.at(-1);
  const facts = [
    ['Message', run.message],
    ['Signed-in customer', run.customerId],
    [
      'Model prediction',
      classification
        ? classification.confidence === null
          ? `${readable(classification.intent)}, by the language model ${classification.modelVersion}`
          : `${readable(classification.intent)}, ${formatPercent(classification.confidence)} confident${classification.lowConfidence ? ' (too low to act on)' : ''}, version ${classification.modelVersion}`
        : 'Not used',
    ],
    ['Handled as', response.issues.map(readable).join(', ') || 'Unclear request'],
    [
      'Reply worded by',
      response.provider === 'mock' ? 'Rules (no language model)' : response.provider,
    ],
    [
      'Total time',
      lastStep ? `${(lastStep.startedMs + lastStep.durationMs).toFixed(1)} ms` : 'n/a',
    ],
    ['Request ID', response.requestId],
  ] as const;
  return (
    <div className="space-y-6">
      <label className="block text-sm font-medium">
        Run
        <select
          value={response.executionId}
          onChange={(event) => setSelectedId(event.target.value)}
          className="mt-1 block w-full rounded border border-line bg-surface px-3 py-2 font-normal"
        >
          {runs.map((item) => (
            <option key={item.response.executionId} value={item.response.executionId}>
              {formatTime(item.recordedAt)}, {item.source}: {item.message.slice(0, 80)}
            </option>
          ))}
        </select>
      </label>

      <Panel title="Summary" tour="trace-summary">
        <dl className="divide-y divide-line text-sm">
          {facts.map(([name, value]) => (
            <div key={name} className="grid gap-x-4 py-2 sm:grid-cols-[11rem_1fr]">
              <dt className="text-muted">{name}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <Panel title="Tool calls" tour="tool-calls">
        {execution.toolCalls.length === 0 ? (
          <p className="text-sm text-muted">No tool was called.</p>
        ) : (
          <Table
            caption="Tool calls"
            head={['Tool', 'Arguments', 'Risk', 'Result', 'Attempts', 'Duration']}
          >
            {execution.toolCalls.map((call, index) => (
              <tr key={index}>
                <td>
                  <code>{call.tool}</code>
                </td>
                <td>
                  <code className="text-xs">{JSON.stringify(call.arguments)}</code>
                </td>
                <td>
                  <Badge tone={RISK[call.riskLevel]}>{readable(call.riskLevel)}</Badge>
                </td>
                <td>
                  {readable(call.status)}
                  {call.error && <span className="text-bad"> ({call.error})</span>}
                </td>
                <td className="tabular-nums">{call.attempts}</td>
                <td className="tabular-nums">{call.durationMs.toFixed(1)} ms</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <ResultView response={response} />

      <Panel title="Timeline">
        <Timeline steps={execution.steps} />
      </Panel>
    </div>
  );
}

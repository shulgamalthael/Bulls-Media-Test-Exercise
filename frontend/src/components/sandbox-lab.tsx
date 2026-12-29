'use client';

import { useState } from 'react';
import { RecordEditor } from '@/components/record-editor';
import { DecisionPanel, EvidencePanels } from '@/components/result-view';
import { Timeline } from '@/components/timeline';
import { Button, Failure, Loading, Panel, Table } from '@/components/ui';
import { decideApproval, listScenarios, resetSandbox, runSandbox } from '@/lib/api';
import { formatTime } from '@/lib/format';
import { actionLabel, readable } from '@/lib/labels';
import { recordRun } from '@/lib/run-history';
import { compareDraft, draftOf, type Draft } from '@/lib/sandbox-draft';
import type { AgentResponse, Records, Sandbox, ScenarioSummary } from '@/lib/types';
import { messageOf, useLoad } from '@/lib/use-load';

const MAX_MESSAGE = 2000;

interface Run {
  message: string;
  changes: string;
  response: AgentResponse;
}

async function openSandbox(): Promise<{ scenarios: ScenarioSummary[]; sandbox: Sandbox }> {
  const scenarios = (await listScenarios()).filter(({ kind }) => kind !== 'adversarial');
  return { scenarios, sandbox: await resetSandbox(scenarios[0]?.customerId ?? 'cust_001') };
}

export function SandboxLab() {
  const { state, reload } = useLoad(openSandbox);
  if (state.kind === 'loading') return <Loading what="your sandbox" />;
  if (state.kind === 'error') return <Failure message={state.message} onRetry={reload} />;
  return <Workbench {...state.data} />;
}

function Workbench({
  scenarios,
  sandbox: initial,
}: {
  scenarios: ScenarioSummary[];
  sandbox: Sandbox;
}) {
  const [scenarioId, setScenarioId] = useState(scenarios[0]?.id ?? '');
  const [message, setMessage] = useState(scenarios[0]?.message ?? '');
  const [sandbox, setSandbox] = useState(initial);
  const [draft, setDraft] = useState<Draft>(draftOf(initial.records));
  /** Changes whenever the records come from the server, so that the inputs start afresh. */
  const [version, setVersion] = useState(0);
  const [runs, setRuns] = useState<Run[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [approval, setApproval] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const customerId = sandbox.records.customer?.id ?? '';
  const { changes, descriptions } = compareDraft(sandbox.records, draft);
  const latest = runs.at(-1);
  const pendingId = approval === null ? latest?.response.safety.approvalIds[0] : undefined;

  const accept = (records: Records) => {
    setSandbox((current) => ({ ...current, records }));
    setDraft(draftOf(records));
    setVersion((current) => current + 1);
  };

  const attempt = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };

  const reset = (scenario: ScenarioSummary | undefined) =>
    attempt(async () => {
      if (!scenario) return;
      const next = await resetSandbox(scenario.customerId, sandbox.sandboxId);
      setSandbox(next);
      setDraft(draftOf(next.records));
      setVersion((current) => current + 1);
      setScenarioId(scenario.id);
      setMessage(scenario.message);
      setRuns([]);
      setNotes([]);
      setApproval(null);
    });

  const run = () =>
    attempt(async () => {
      const text = message.trim();
      const { response, records } = await runSandbox({
        sandboxId: sandbox.sandboxId,
        customerId,
        message: text,
        changes,
      });
      const made = [...notes, ...descriptions];
      setRuns((current) => [
        ...current,
        { message: text, changes: made.join('; ') || 'none', response },
      ]);
      setNotes([]);
      setApproval(null);
      accept(records);
      recordRun({ source: 'Sandbox', message: text, customerId, response });
    });

  const decide = (decision: 'approve' | 'reject') =>
    attempt(async () => {
      if (!pendingId) return;
      const result = await decideApproval(sandbox.sandboxId, pendingId, decision);
      setApproval(
        result.status === 'succeeded'
          ? 'Approved and carried out. The records on this page are updated. Run the agent again to see the effect.'
          : `Nothing was changed. ${result.reason ?? ''}`,
      );
      if (result.status === 'succeeded') setNotes(['approved action carried out']);
      accept(result.records);
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 basis-full text-sm font-medium sm:basis-0">
          Start from
          <select
            value={scenarioId}
            disabled={busy}
            onChange={(event) => void reset(scenarios.find(({ id }) => id === event.target.value))}
            className="mt-1 block w-full rounded border border-line bg-surface px-3 py-2 font-normal"
          >
            {scenarios.map(({ id, title, customerId: owner }) => (
              <option key={id} value={id}>
                {title} ({owner})
              </option>
            ))}
          </select>
        </label>
        <Button
          disabled={busy}
          onClick={() => void reset(scenarios.find(({ id }) => id === scenarioId))}
        >
          Reset everything
        </Button>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="1. Change the records">
          <RecordEditor
            key={`${sandbox.sandboxId}-${version}`}
            draft={draft}
            today={sandbox.today}
            onChange={setDraft}
          />
        </Panel>
        <div className="space-y-4">
          <Panel title="2. Write as the customer">
            <label className="block text-sm">
              <span className="sr-only">Customer message</span>
              <textarea
                value={message}
                maxLength={MAX_MESSAGE}
                rows={4}
                onChange={(event) => setMessage(event.target.value)}
                className="w-full rounded border border-line bg-surface p-3"
              />
            </label>
            <p className="mt-2 mb-4 text-sm text-muted">
              {descriptions.length === 0
                ? 'No unsaved changes to the records.'
                : `Will be applied first: ${descriptions.join('; ')}.`}
            </p>
            <Button primary disabled={busy || message.trim() === ''} onClick={() => void run()}>
              {busy ? 'Working' : runs.length > 0 ? 'Apply and run again' : 'Run the agent'}
            </Button>
          </Panel>
          <div aria-live="polite" className="space-y-4">
            {error && <Failure message={error} />}
            {latest && <DecisionPanel response={latest.response} />}
          </div>
          {(pendingId || approval) && (
            <Panel title="Your decision as a member of staff">
              <div aria-live="polite" className="space-y-3 text-sm">
                {pendingId ? (
                  <>
                    <p>
                      The agent proposes an action it may not carry out itself. The business rules
                      are checked once more when you approve. No real money or account is involved.
                    </p>
                    <div className="flex gap-3">
                      <Button primary disabled={busy} onClick={() => void decide('approve')}>
                        Approve
                      </Button>
                      <Button disabled={busy} onClick={() => void decide('reject')}>
                        Reject
                      </Button>
                    </div>
                  </>
                ) : (
                  <p>{approval}</p>
                )}
              </div>
            </Panel>
          )}
          <p className="text-sm text-muted">
            This is your private copy of synthetic records. It is deleted after{' '}
            <time dateTime={sandbox.expiresAt} suppressHydrationWarning>
              {formatTime(sandbox.expiresAt)}
            </time>
            . The rules treat {sandbox.today.slice(0, 10)} as today.
          </p>
        </div>
      </div>

      {runs.length > 0 && (
        <Panel title="Compare runs">
          <Table
            caption="Runs in this sandbox"
            head={[
              'Run',
              'Changes before the run',
              'Message',
              'Decision',
              'Reason',
              'Contradictions',
            ]}
          >
            {runs.map(({ changes: made, message: text, response }, index) => {
              const previous = runs[index - 1]?.response.decision.reasonCode;
              const { action, reasonCode } = response.decision;
              return (
                <tr key={response.executionId} className="align-top">
                  <td className="tabular-nums">{index + 1}</td>
                  <td>{made}</td>
                  <td className="max-w-56">
                    {text.length > 120 ? `${text.slice(0, 120)}…` : text}
                  </td>
                  <td>{actionLabel(action).label}</td>
                  <td>
                    {readable(reasonCode)}
                    {previous !== undefined && previous !== reasonCode && (
                      <strong className="text-accent"> (changed)</strong>
                    )}
                  </td>
                  <td className="tabular-nums">{response.contradictions.length}</td>
                </tr>
              );
            })}
          </Table>
        </Panel>
      )}
      {latest && (
        <>
          <EvidencePanels response={latest.response} />
          <Panel title="Timeline of the latest run">
            <Timeline steps={latest.response.execution.steps} />
          </Panel>
        </>
      )}
    </div>
  );
}

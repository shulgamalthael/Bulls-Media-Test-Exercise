import { SuggestedSteps } from '@/components/suggested-steps';
import { Badge, Panel } from '@/components/ui';
import { actionLabel, claimLabel, readable, safetyEventLabel } from '@/lib/labels';
import type { AgentResponse } from '@/lib/types';

/** The outcome of one execution: reply, decision, and what it is based on. */
export function ResultView({ response }: { response: AgentResponse }) {
  return (
    <div className="space-y-4">
      <DecisionPanel response={response} />
      <EvidencePanels response={response} />
    </div>
  );
}

export function DecisionPanel({ response }: { response: AgentResponse }) {
  const { decision, safety, status, summary } = response;
  const { label, tone } = actionLabel(decision.action);
  return (
    <Panel title="Decision" tour="decision" aside={<Badge tone={tone}>{label}</Badge>}>
      <p className="border-l-4 border-accent pl-4">{summary}</p>
      <SuggestedSteps key={response.executionId} steps={response.suggestedSteps} />
      <p className="mt-3 text-sm text-muted">
        Reason: {readable(decision.reasonCode)}. Highest risk: {safety.riskLevel.toLowerCase()}.
        {safety.approvalRequired &&
          ' The action has not been carried out. A person has to approve it first.'}
      </p>
      {status !== 'completed' && (
        <p className="mt-3 text-sm text-warn">
          {response.quotaResetsAt !== null
            ? 'The language model’s limit is used up, so our own model and fixed rules answered.'
            : status === 'degraded'
              ? 'Part of the system was unavailable, so this answer was made with reduced capability.'
              : 'The execution was stopped and handed to a person.'}
        </p>
      )}
      {safety.events.map((event) => (
        <p key={event} className="mt-3 text-sm text-warn">
          Safety: {safetyEventLabel(event)}.
        </p>
      ))}
    </Panel>
  );
}

export function EvidencePanels({ response }: { response: AgentResponse }) {
  const { contradictions, claims, verifiedFacts } = response;
  const unconfirmed = claims.filter(
    (claim) => !contradictions.some((contradiction) => contradiction.claim === claim),
  );
  return (
    <div data-tour="evidence" className="grid gap-4 md:grid-cols-2">
      <Panel title="What the customer claims">
        {claims.length === 0 && contradictions.length === 0 ? (
          <p className="text-sm text-muted">No statement that can be checked.</p>
        ) : (
          <ul className="space-y-3 text-sm">
            {contradictions.map(({ claim, record, recordId }) => (
              <li key={claim}>
                <p className="font-medium">“{claimLabel(claim)}”</p>
                <p className="text-bad">
                  Contradicted: {record.replace(/\.$/, '')}.{' '}
                  {recordId && <code className="text-xs">{recordId}</code>}
                </p>
              </li>
            ))}
            {unconfirmed.map((claim) => (
              <li key={claim}>
                <p className="font-medium">“{claimLabel(claim)}”</p>
                <p className="text-muted">Not contradicted by the records.</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="What the records show">
        {verifiedFacts.length === 0 ? (
          <p className="text-sm text-muted">Nothing was looked up.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {verifiedFacts.map(({ code, statement, recordId }) => (
              <li key={`${code}-${recordId}`}>
                {statement} {recordId && <code className="text-xs text-muted">{recordId}</code>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

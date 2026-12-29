import { Badge } from '@/components/ui';
import { readable, stepLabel, type Tone } from '@/lib/labels';
import type { Json, Step } from '@/lib/types';

const STATUS: Record<Step['status'], { label: string; tone: Tone }> = {
  ok: { label: 'OK', tone: 'ok' },
  warning: { label: 'Warning', tone: 'warn' },
  error: { label: 'Error', tone: 'bad' },
};

const text = (value: Json | undefined): string => (typeof value === 'string' ? value : '');

/** One line that says what the step found. The full detail stays available below it. */
function describe({ type, detail }: Step): string {
  switch (type) {
    case 'tool_executed': {
      const attempts = Number(detail.attempts ?? 1);
      return [
        text(detail.tool),
        readable(text(detail.status)).toLowerCase(),
        `${text(detail.riskLevel).toLowerCase()} risk`,
        ...(attempts > 1 ? [`${attempts} attempts`] : []),
      ].join(', ');
    }
    case 'plan_created': {
      const calls = Array.isArray(detail.calls) ? (detail.calls as { tool: string }[]) : [];
      return calls.length === 0
        ? 'Nothing more to look up'
        : `Next: ${calls.map(({ tool }) => tool).join(', ')}`;
    }
    case 'request_classified': {
      const issues = Array.isArray(detail.issues) ? (detail.issues as string[]) : [];
      return issues.length === 0 ? 'No clear request found' : issues.map(readable).join(', ');
    }
    case 'message_screened': {
      const events = Array.isArray(detail.events) ? detail.events.length : 0;
      return events === 0 ? 'Nothing suspicious' : 'Suspicious content found';
    }
    case 'facts_verified': {
      const count = (value: Json | undefined) => (Array.isArray(value) ? value.length : 0);
      return `${count(detail.facts)} facts, ${count(detail.contradictions)} contradictions`;
    }
    case 'decision_made':
      return readable(text(detail.reasonCode));
    default:
      return '';
  }
}

export function Timeline({ steps }: { steps: readonly Step[] }) {
  return (
    <ol className="space-y-2">
      {steps.map((step) => (
        <li key={step.sequence} className="rounded border border-line px-4 py-3 text-sm">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-muted tabular-nums">{step.sequence}</span>
            <span className="font-medium">{stepLabel(step.type)}</span>
            <span className="text-muted">{describe(step)}</span>
            <span className="ml-auto flex items-baseline gap-3">
              {step.status !== 'ok' && (
                <Badge tone={STATUS[step.status].tone}>{STATUS[step.status].label}</Badge>
              )}
              <span className="text-muted tabular-nums">{step.durationMs.toFixed(1)} ms</span>
            </span>
          </div>
          <details className="mt-1">
            <summary className="w-fit cursor-pointer text-xs text-accent">Details</summary>
            <pre className="mt-2 max-h-72 overflow-auto rounded bg-canvas p-3 text-xs">
              {JSON.stringify(step.detail, null, 2)}
            </pre>
          </details>
        </li>
      ))}
    </ol>
  );
}

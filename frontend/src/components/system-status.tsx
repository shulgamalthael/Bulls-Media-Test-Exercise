'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchHealth, type Health } from '@/lib/health';
import { onReady } from '@/lib/wake';

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'loaded'; health: Health };

type Tone = 'ok' | 'warn' | 'bad';

const TONE_CLASS: Record<Tone, string> = { ok: 'text-ok', warn: 'text-warn', bad: 'text-bad' };

function describe({ status, database, ml }: Health): { name: string; text: string; tone: Tone }[] {
  return [
    {
      name: 'Overall',
      ...{
        ok: { text: 'Fully working', tone: 'ok' as const },
        degraded: { text: 'Working with reduced capability', tone: 'warn' as const },
        down: { text: 'Unavailable', tone: 'bad' as const },
      }[status],
    },
    {
      name: 'Business database',
      ...(database.status === 'up'
        ? { text: 'Connected', tone: 'ok' as const }
        : { text: 'Unreachable', tone: 'bad' as const }),
    },
    {
      name: 'ML service',
      ...{
        up: { text: 'Connected', tone: 'ok' as const },
        down: { text: 'Unreachable', tone: 'warn' as const },
        not_configured: { text: 'Not configured', tone: 'warn' as const },
      }[ml.status],
    },
    {
      name: 'Intent model',
      ...(ml.modelStatus === 'ready'
        ? { text: `Version ${ml.modelVersion}`, tone: 'ok' as const }
        : ml.modelStatus === 'not_trained'
          ? { text: 'Not trained yet', tone: 'warn' as const }
          : { text: 'Unknown', tone: 'warn' as const }),
    },
  ];
}

export function SystemStatus() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback((signal: AbortSignal) => {
    fetchHealth(signal).then(
      (health) => setState({ kind: 'loaded', health }),
      () => {
        if (!signal.aborted || signal.reason?.name === 'TimeoutError') setState({ kind: 'error' });
      },
    );
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const refresh = useCallback(() => {
    setState({ kind: 'loading' });
    load(AbortSignal.timeout(10_000));
  }, [load]);

  useEffect(() => onReady(refresh), [refresh]);

  return (
    <section aria-labelledby="status-heading" className="rounded border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-4">
        <h2 id="status-heading" className="font-semibold">
          Live system status
        </h2>
        <button
          type="button"
          onClick={refresh}
          disabled={state.kind === 'loading'}
          className="rounded border border-line px-3 py-1.5 text-sm hover:bg-canvas disabled:opacity-60"
        >
          Check again
        </button>
      </div>
      <div aria-live="polite" className="mt-4 min-h-32 text-sm">
        {state.kind === 'loading' && (
          <p className="text-muted">
            Checking the services. On free hosting, sleeping services can take about a minute to
            wake.
          </p>
        )}
        {state.kind === 'error' && (
          <p className="text-bad">
            The API did not respond. It may still be starting, so wait a moment and check again.
          </p>
        )}
        {state.kind === 'loaded' && (
          <dl className="divide-y divide-line">
            {describe(state.health).map(({ name, text, tone }) => (
              <div key={name} className="flex justify-between gap-4 py-2">
                <dt className="text-muted">{name}</dt>
                <dd className={`font-medium ${TONE_CLASS[tone]}`}>{text}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

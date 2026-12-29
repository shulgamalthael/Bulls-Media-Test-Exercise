'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { checkServices, useWake } from '@/lib/wake';

const WAITING = {
  api: {
    title: 'The server is waking up',
    text: 'This demo runs on free hosting, which stops the server when nobody visits. Starting it usually takes about a minute. The page then continues by itself.',
  },
  model: {
    title: 'The server is ready, our ML model is still starting',
    text: 'You can already look around. Until the model is ready, the agent works with reduced capability.',
  },
};

const FAILED = {
  api: 'The server has not started within three minutes.',
  model: 'Our ML model has not started. The agent works with reduced capability.',
};

/** Tells on every page that a sleeping service is being started. */
export function WakeNotice() {
  const wake = useWake();
  useEffect(() => void checkServices(), []);

  return (
    <div role="status" className="sticky top-3 z-10">
      {wake.kind !== 'idle' && (
        <div className="mb-6 rounded border border-accent bg-surface p-4 text-sm shadow-md">
          {wake.kind === 'waiting' && (
            <div className="flex gap-3">
              <span
                aria-hidden
                className="mt-0.5 size-4 shrink-0 rounded-full border-2 border-accent border-t-transparent motion-safe:animate-spin"
              />
              <div>
                <p className="font-semibold">{WAITING[wake.missing].title}</p>
                <p className="mt-1 text-muted">{WAITING[wake.missing].text}</p>
                <Elapsed since={wake.since} />
              </div>
            </div>
          )}
          {wake.kind === 'ready' && <p className="font-semibold text-ok">Everything is running.</p>}
          {wake.kind === 'failed' && (
            <div className="space-y-3">
              <p className="text-bad">{FAILED[wake.missing]}</p>
              <Button onClick={() => void checkServices()}>Check again</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Hidden from screen readers, which would otherwise announce every second. */
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <p aria-hidden className="mt-1 text-muted tabular-nums">
      Waiting for {Math.max(0, Math.round((now - since) / 1_000))} s
    </p>
  );
}

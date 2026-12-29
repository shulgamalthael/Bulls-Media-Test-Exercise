'use client';

import { useSyncExternalStore } from 'react';
import { fetchHealth } from './health';

/** Free hosting stops idle services. This watches them start, so that visitors know why they wait. */
export type Wake =
  | { kind: 'idle' }
  | { kind: 'waiting'; missing: Missing; since: number }
  | { kind: 'ready' }
  | { kind: 'failed'; missing: Missing };

type Missing = 'api' | 'model';

const IDLE: Wake = { kind: 'idle' };
/** A service that is awake answers sooner, so nothing is shown. */
const GRACE_MS = 2_000;
const POLL_MS = 3_000;
const ATTEMPT_MS = 30_000;
const GIVE_UP_MS = 180_000;
const READY_SHOWN_MS = 5_000;

let wake: Wake = IDLE;
let checking = false;
const views = new Set<() => void>();
const readyListeners = new Set<() => void>();

/** Read through a function: TypeScript does not expect a module variable to change during an await. */
const current = () => wake;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function show(next: Wake): void {
  wake = next;
  views.forEach((notify) => notify());
}

async function findMissing(): Promise<Missing | null> {
  try {
    const { database, ml } = await fetchHealth(AbortSignal.timeout(ATTEMPT_MS));
    if (database.status !== 'up') return 'api';
    return ml.status === 'down' ? 'model' : null;
  } catch {
    return 'api'; // While it starts, the host answers with an error, its own page, or not at all.
  }
}

/** Asks whether everything runs, and keeps asking until it does. Repeated calls share one check. */
export async function checkServices(): Promise<void> {
  if (checking) return;
  checking = true;
  const since = Date.now();
  const grace = setTimeout(() => show({ kind: 'waiting', missing: 'api', since }), GRACE_MS);
  let missing = await findMissing();
  clearTimeout(grace);
  while (missing && Date.now() - since < GIVE_UP_MS) {
    show({ kind: 'waiting', missing, since });
    await sleep(POLL_MS);
    missing = await findMissing();
  }
  checking = false;
  if (missing) return show({ kind: 'failed', missing });
  if (current().kind !== 'waiting') return show(IDLE);

  const ready: Wake = { kind: 'ready' };
  show(ready);
  readyListeners.forEach((notify) => notify());
  await sleep(READY_SHOWN_MS);
  if (current() === ready) show(IDLE);
}

/** Calls back when the services are up after a wait. Returns how to stop listening. */
export function onReady(listener: () => void): () => void {
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}

export function useWake(): Wake {
  return useSyncExternalStore(
    (notify) => {
      views.add(notify);
      return () => {
        views.delete(notify);
      };
    },
    () => wake,
    () => IDLE,
  );
}

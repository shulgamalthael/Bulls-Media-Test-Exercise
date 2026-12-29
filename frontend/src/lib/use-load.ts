'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from './api';

type State<T> =
  { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'loaded'; data: T };

export const messageOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';

/** Loads data on mount. `load` must keep its identity between renders. */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<State<T>>({ kind: 'loading' });

  const start = useCallback(
    (signal: AbortSignal) => {
      load(signal).then(
        (data) => {
          if (!signal.aborted) setState({ kind: 'loaded', data });
        },
        (error: unknown) => {
          if (!signal.aborted) setState({ kind: 'error', message: messageOf(error) });
        },
      );
    },
    [load],
  );

  useEffect(() => {
    const controller = new AbortController();
    start(controller.signal);
    return () => controller.abort();
  }, [start]);

  const reload = () => {
    setState({ kind: 'loading' });
    start(new AbortController().signal);
  };
  return { state, reload };
}

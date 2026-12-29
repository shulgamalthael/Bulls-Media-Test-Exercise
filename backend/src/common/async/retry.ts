export class TimeoutError extends Error {
  constructor(message = 'Operation timed out') {
    super(message);
    this.name = 'TimeoutError';
  }
}

/** An error that may disappear on a second attempt. */
export class TransientError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'TransientError';
  }
}

export interface RetryOptions {
  /** Total attempts, including the first. */
  attempts: number;
  timeoutMs: number;
  /** Aborting stops the current attempt and prevents further ones. */
  signal: AbortSignal;
  delayMs?: number;
}

export interface Attempted<T> {
  value: T;
  attempts: number;
}

/** Carries the number of attempts out of a failed call, for the trace. */
export class AttemptsFailedError extends Error {
  constructor(
    readonly attempts: number,
    override readonly cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : 'Unknown error');
    this.name = 'AttemptsFailedError';
  }
}

const isRetryable = (error: unknown): boolean =>
  error instanceof TimeoutError || error instanceof TransientError;

/** Runs an operation with a time limit per attempt. Only transient errors are retried. */
export async function retry<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  { attempts, timeoutMs, signal, delayMs = 50 }: RetryOptions,
): Promise<Attempted<T>> {
  for (let attempt = 1; ; attempt++) {
    try {
      return { value: await withTimeout(operation, timeoutMs, signal), attempts: attempt };
    } catch (error) {
      if (signal.aborted || attempt >= attempts || !isRetryable(error)) {
        throw new AttemptsFailedError(attempt, error);
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
    }
  }
}

async function withTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  outer: AbortSignal,
): Promise<T> {
  if (outer.aborted) throw new TimeoutError('Execution was stopped');
  const controller = new AbortController();
  let stop: (error: Error) => void = () => undefined;
  const stopped = new Promise<never>((_resolve, reject) => {
    stop = reject;
  });
  const timer = setTimeout(() => {
    stop(new TimeoutError());
  }, timeoutMs);
  const onAbort = (): void => {
    stop(new TimeoutError('Execution was stopped'));
  };
  outer.addEventListener('abort', onAbort, { once: true });
  try {
    return await Promise.race([operation(controller.signal), stopped]);
  } finally {
    clearTimeout(timer);
    outer.removeEventListener('abort', onAbort);
    controller.abort();
  }
}

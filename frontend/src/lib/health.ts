export interface Health {
  status: 'ok' | 'degraded' | 'down';
  database: { status: ComponentStatus };
  ml: {
    status: ComponentStatus;
    modelStatus: 'ready' | 'not_trained' | null;
    modelVersion: string | null;
  };
}

type ComponentStatus = 'up' | 'down' | 'not_configured';

/** A 503 still carries a health report; anything else that is not JSON health is an error. */
export async function fetchHealth(signal: AbortSignal): Promise<Health> {
  const response = await fetch('/api/v1/health', { signal, cache: 'no-store' });
  if (!response.ok && response.status !== 503) {
    throw new Error(`Health check failed with HTTP ${response.status}`);
  }
  const body = (await response.json()) as Partial<Health>;
  if (!body.status || !body.database || !body.ml) {
    throw new Error('Unexpected health response');
  }
  return body as Health;
}

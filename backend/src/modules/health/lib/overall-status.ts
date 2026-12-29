import type { ComponentStatus, OverallStatus } from '../types';

/**
 * Without the database no fact can be verified, so the system is down. Without a
 * working model it still runs with a safe fallback, so it is only degraded.
 */
export function overallStatus(
  database: ComponentStatus,
  ml: ComponentStatus,
  modelReady: boolean,
): OverallStatus {
  if (database !== 'up') return 'down';
  return ml === 'up' && modelReady ? 'ok' : 'degraded';
}

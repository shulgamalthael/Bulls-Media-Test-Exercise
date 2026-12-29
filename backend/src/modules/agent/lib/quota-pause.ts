const DEFAULT_PAUSE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The parts of Google's error details that say which limit was reached. */
interface GoogleDetail {
  violations?: { quotaId?: string }[];
  retryDelay?: string;
}

/**
 * How long a service that refused with "too many requests" wants to be left alone, in
 * milliseconds: from the standard header, OpenRouter's reset time or Google's error details.
 */
export function quotaPause(headers: Headers, body: string, now: Date): number {
  const { daily, retryDelay } = googleLimit(body);
  // Google's daily quota returns at midnight Pacific time, whatever delay it suggests.
  if (daily) return untilPacificMidnight(now);
  const candidates = [
    Number(headers.get('retry-after')) * 1000,
    Number(headers.get('x-ratelimit-reset')) - now.getTime(),
    retryDelay,
  ];
  return Math.min(candidates.find((value) => value > 0) ?? DEFAULT_PAUSE_MS, DAY_MS);
}

function googleLimit(body: string): { daily: boolean; retryDelay: number } {
  let details: GoogleDetail[] = [];
  try {
    // The OpenAI-compatible endpoint wraps the error in a list.
    const parsed = JSON.parse(body) as unknown;
    const [first] = (Array.isArray(parsed) ? parsed : [parsed]) as {
      error?: { details?: unknown };
    }[];
    if (Array.isArray(first?.error?.details)) details = first.error.details as GoogleDetail[];
  } catch {
    // Not JSON, so not from Google.
  }
  const violations = details.flatMap(({ violations: list }) => list ?? []);
  return {
    daily: violations.some(({ quotaId }) => quotaId?.includes('PerDay')),
    retryDelay:
      Math.max(0, ...details.map((detail) => parseFloat(detail.retryDelay ?? '0'))) * 1000,
  };
}

/** Off by an hour on the two days a year when the clocks change. */
function untilPacificMidnight(now: Date): number {
  const time = now.toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles' });
  const [hours = 0, minutes = 0, seconds = 0] = time.split(':').map(Number);
  return DAY_MS - ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

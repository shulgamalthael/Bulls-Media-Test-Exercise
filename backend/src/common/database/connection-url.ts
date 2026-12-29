const IDLE_PARAMETER = 'max_idle_connection_lifetime';
const IDLE_SECONDS = '60';

/**
 * Serverless databases close connections when they suspend, by default after five idle minutes.
 * Prisma would keep offering the dead ones, and each would fail one request. An explicit value
 * in the URL wins.
 */
export function withIdleLimit(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  if (!url.searchParams.has(IDLE_PARAMETER)) url.searchParams.set(IDLE_PARAMETER, IDLE_SECONDS);
  return url.toString();
}

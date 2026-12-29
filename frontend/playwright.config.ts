import { defineConfig } from '@playwright/test';

/**
 * Browser tests against a running system: the local stack, or a deployed one through BASE_URL.
 * They use the installed Chrome, so no browser is downloaded.
 */
const baseURL = process.env.BASE_URL ?? 'http://localhost:3000';
const isLocal = new URL(baseURL).hostname === 'localhost';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // Few at a time: all tests share one rate limit, and free hosting is slow.
  workers: 2,
  // Sleeping services on free hosting need about a minute to wake.
  timeout: isLocal ? 30_000 : 180_000,
  expect: { timeout: isLocal ? 10_000 : 90_000 },
  reporter: 'list',
  use: { baseURL, channel: 'chrome', trace: 'retain-on-failure' },
});

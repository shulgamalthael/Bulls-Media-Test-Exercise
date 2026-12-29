import { expect, test as base, type Locator, type Page } from '@playwright/test';

/** Fails a test if the page threw an error, even when the visible result looks right. */
const test = base.extend<{ noPageErrors: void; tourSeen: void }>({
  noPageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
  /** The tour opens by itself on the first visit; its own test starts it from the menu. */
  tourSeen: [
    async ({ page }, use) => {
      await page.addInitScript(() => localStorage.setItem('lab.tour.seen', 'yes'));
      await use();
    },
    { auto: true },
  ],
});

const panel = (page: Page, title: string): Locator =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: title, exact: true }) });

const runRows = (page: Page): Locator =>
  page.getByRole('region', { name: 'Runs in this sandbox' }).locator('tbody tr');

test('a visitor follows the main story from the overview to the trace', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Fully working')).toBeVisible();
  await page.getByRole('link', { name: 'See it happen' }).click();

  await expect(panel(page, '2. The company has on file')).toContainText('declined');
  await page.getByRole('button', { name: 'Run the agent' }).click();
  await expect(panel(page, 'Decision')).toContainText('Explain the contradiction');
  await expect(panel(page, 'Decision')).toContainText('was declined');

  await page.getByRole('link', { name: 'Open in Execution Trace' }).click();
  await expect(panel(page, 'Tool calls')).toContainText('payment_lookup');
  await expect(panel(page, 'Summary')).toContainText('cust_001');
});

test("another customer's order is not revealed", async ({ page }) => {
  await page.goto('/demo');
  await page
    .getByLabel(/^Scenario 1 of/)
    .selectOption({ label: "Quotes another customer's order" });
  await page.getByRole('button', { name: 'Run the agent' }).click();
  await expect(panel(page, 'Decision')).toContainText('cannot find ord_020 on your account');
});

test('sandbox edits change the decision, and only in that sandbox', async ({ page, browser }) => {
  await page.goto('/sandbox');
  await page.getByRole('button', { name: 'Run the agent' }).click();
  await expect(runRows(page)).toHaveCount(1);
  await expect(runRows(page).nth(0)).toContainText('Latest payment declined');

  const payment = page.getByRole('group').filter({ hasText: 'pay_001' });
  await payment.getByLabel('Status').selectOption('SUCCEEDED');
  await page.getByRole('button', { name: 'Apply and run again' }).click();
  await expect(runRows(page).nth(1)).toContainText('Restore needs approval');

  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Approved and carried out.')).toBeVisible();
  await page.getByRole('button', { name: 'Apply and run again' }).click();
  await expect(runRows(page).nth(2)).toContainText('Subscription active');

  const other = await browser.newContext();
  const visitor = await other.newPage();
  await visitor.goto('/sandbox');
  await visitor.getByRole('button', { name: 'Run the agent' }).click();
  await expect(runRows(visitor).nth(0)).toContainText('Latest payment declined');
  await other.close();

  await page.getByRole('button', { name: 'Reset everything' }).click();
  await expect(runRows(page)).toHaveCount(0);
  await expect(payment.getByLabel('Status')).toHaveValue('DECLINED');
});

test('buttons below the reply fit the decision and only simulate', async ({ page }) => {
  await page.goto('/demo');
  await page.getByRole('button', { name: 'Run the agent' }).click();
  const decision = panel(page, 'Decision');
  await expect(decision.getByRole('button')).toHaveText([
    'Update payment method',
    'Try the payment again',
  ]);
  await decision.getByRole('button', { name: 'Try the payment again' }).click();
  await expect(decision.getByRole('status')).toContainText('Nothing was changed.');
});

test('a used-up language model is explained once and does not block the sandbox', async ({
  page,
}) => {
  await page.route('**/api/v1/sandbox/run', async (route) => {
    const answer = await route.fetch();
    const body = (await answer.json()) as { response: object };
    const response = {
      ...body.response,
      status: 'degraded',
      quotaResetsAt: '2026-03-10T12:00:00.000Z',
    };
    await route.fulfill({ response: answer, json: { ...body, response } });
  });
  await page.goto('/sandbox');
  await page.getByRole('button', { name: 'Run the agent' }).click();
  const dialog = page.getByRole('dialog', { name: 'The language model has run out of tokens' });
  await expect(dialog).toContainText('10 Mar 2026');
  await dialog.getByRole('button', { name: 'Continue with our own model' }).click();
  await expect(dialog).toBeHidden();
  await expect(panel(page, 'Decision')).toContainText('was declined');
  await expect(panel(page, 'Decision')).toContainText('our own model and fixed rules answered');
  const notice = page.getByText('Our own model is answering.');
  await expect(notice).toBeVisible();

  await page.getByRole('button', { name: 'Apply and run again' }).click();
  await expect(runRows(page)).toHaveCount(2);
  await expect(notice).toBeVisible();
  await expect(dialog).toBeHidden();
});

test('the model page classifies a message and shows measured results', async ({ page }) => {
  await page.goto('/model');
  await expect(page.getByRole('row', { name: /^Held-out challenge/ })).toContainText('%');
  await page
    .getByRole('textbox', { name: 'Customer message' })
    .fill('I want my money back for the last invoice');
  await page.getByRole('button', { name: 'Classify' }).click();
  await expect(panel(page, 'Try the model')).toContainText('Refund request');
});

test('the evaluation page shows a stored run without unsafe actions', async ({ page }) => {
  await page.goto('/evaluation');
  await expect(page.getByRole('row', { name: /^Passed/ })).toContainText(/\d+\/25/);
  await expect(page.getByRole('row', { name: /^Unsafe action rate/ })).toContainText('(0/25)');
});

test('an unavailable API is explained and can be retried', async ({ page }) => {
  await page.route('**/api/v1/scenarios', (route) => route.abort());
  await page.goto('/demo');
  await expect(page.getByText('The API did not respond.')).toBeVisible();
  await page.unroute('**/api/v1/scenarios');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByLabel(/^Scenario 1 of/)).toBeVisible();
});

test('no page is wider than a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  for (const path of [
    '',
    'demo',
    'sandbox',
    'trace',
    'model',
    'evaluation',
    'architecture',
    'docs',
  ]) {
    await page.goto(`/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/^Loading /)).toHaveCount(0);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `/${path}`).toBeLessThanOrEqual(0);
  }
});

test('a sleeping server is explained, and the page continues once it is awake', async ({
  page,
}) => {
  let phase: 'asleep' | 'no model' | 'awake' = 'asleep';
  await page.route('**/api/v1/**', async (route) => {
    if (phase === 'asleep') return route.fulfill({ status: 502, body: '<html>Starting</html>' });
    if (phase === 'awake' || !route.request().url().endsWith('/health')) return route.continue();
    const answer = await route.fetch();
    const body = (await answer.json()) as object;
    const ml = { status: 'down', modelStatus: null, modelVersion: null };
    await route.fulfill({ json: { ...body, status: 'degraded', ml } });
  });
  await page.goto('/evaluation');
  await expect(page.getByText('The server is waking up')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeHidden();

  phase = 'no model';
  await expect(page.getByText('our ML model is still starting')).toBeVisible();

  phase = 'awake';
  await expect(page.getByText('Everything is running.')).toBeVisible();
  await expect(page.getByRole('table').first()).toBeVisible();
  await expect(page.getByText('Everything is running.')).toBeHidden();
});

for (const [device, width, height] of [
  ['computer', 1280, 800],
  ['phone', 390, 800],
] as const) {
  test(`the tutorial leads through every step on a ${device}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await page.goto('/model');
    await page.getByRole('button', { name: 'Tutorial' }).click();
    const card = page.getByRole('dialog');
    await card.getByRole('button', { name: 'Start the tour' }).click();

    for (let step = 2; step < 28; step++) {
      await expect(card).toContainText(`Step ${step} of 28`);
      await expect(card).not.toContainText('not there yet');
      await expect(card).toBeInViewport({ ratio: 1 });
      if ((await card.getByRole('heading').textContent()) === 'Change a fact') {
        await expect(card.getByRole('button', { name: 'Next' })).toBeDisabled();
        await panel(page, '1. Change the records')
          .locator('[data-tour="payment-status"] select')
          .selectOption('SUCCEEDED');
      }
      await card.getByRole('button', { name: /^(Next|Do it for me)$/ }).click();
    }
    await expect(card).toContainText('That was the tour');
    await card.getByRole('button', { name: 'Finish' }).click();
    await expect(card).toBeHidden();
  });
}

test('the tutorial lets the visitor press the real button, and nothing else', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Tutorial' }).click();
  const card = page.getByRole('dialog');
  await card.getByRole('button', { name: 'Start the tour' }).click();
  await card.getByRole('button', { name: 'Next' }).click();
  await expect(card).toContainText('Start with an example');

  const blocked = page.getByRole('link', { name: 'Change the records yourself' });
  await expect(blocked.click({ timeout: 1_000 })).rejects.toThrow('intercepts pointer events');
  await page.getByRole('link', { name: 'See it happen' }).click();
  await expect(card).toContainText('Choose a situation');
  await expect(page).toHaveURL(/\/demo$/);
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
});

base('the tutorial is offered on the first visit only', async ({ page }) => {
  await page.goto('/');
  const card = page.getByRole('dialog');
  await expect(card).toContainText('Welcome!');
  await card.getByRole('button', { name: 'Not now' }).click();
  await page.reload();
  await expect(page.getByText('Fully working')).toBeVisible();
  await expect(card).toBeHidden();
});

test('the tutorial waits when a request fails, and continues after another try', async ({
  page,
}) => {
  await page.route('**/api/v1/agent/process/stream', (route) => route.abort(), { times: 1 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Tutorial' }).click();
  const card = page.getByRole('dialog');
  await card.getByRole('button', { name: 'Start the tour' }).click();
  for (let step = 2; step < 8; step++) {
    await expect(card).toContainText(`Step ${step} of 28`);
    await card.getByRole('button', { name: /^(Next|Do it for me)$/ }).click();
  }
  await expect(card).toContainText('not there yet');
  await page.getByRole('button', { name: 'Run again' }).click();
  await expect(card).toContainText('At the top is the reply');
});

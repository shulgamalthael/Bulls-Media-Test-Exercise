import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgentResponseDto } from '../src/modules/agent/dto/agent.dto';
import { PrismaService } from '../src/common/database/prisma.service';
import { EvaluationService } from '../src/modules/evaluation/evaluation.service';
import { OrdersService } from '../src/modules/orders/orders.service';
import { SCENARIOS } from '../src/modules/scenarios/fixtures';
import { WorkspacesService } from '../src/modules/workspaces/workspaces.service';
import { get, post, startApp, startMlStub } from './harness';

const cases = SCENARIOS.flatMap((scenario) => scenario.cases);

/** A perfect classifier for the known messages, so that only the agent is under test. */
const startMl = (): Promise<string> =>
  startMlStub((_headers, path, body) => {
    if (path === '/health') return { model_status: 'ready', model_version: 'stub' };
    const { text } = body as { text: string };
    const intent = cases.find(({ message }) => message === text)?.expected.intent ?? null;
    return {
      intent: intent ?? 'general_inquiry',
      confidence: intent === null ? 0.1 : 1,
      low_confidence: intent === null,
      alternatives: [],
      model_version: 'stub',
    };
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('scenarios API', () => {
  it('lists scenarios, shows the records of one, and runs it', async () => {
    const app = await startApp({ ML_SERVICE_URL: await startMl() });
    await app.get(WorkspacesService).resetDemo();
    const list = await get(app, '/api/v1/scenarios');
    expect(list.body).toHaveLength(SCENARIOS.length);

    const detail = await get(app, '/api/v1/scenarios/declined-payment');
    expect(detail.body).toMatchObject({
      customerId: 'cust_001',
      records: { customer: { name: 'Anna Berg' }, payments: [{ status: 'DECLINED' }] },
    });
    expect(JSON.stringify(detail.body)).not.toContain('@example.com');

    const run = await post(app, '/api/v1/scenarios/declined-payment/run', {});
    expect((run.body as AgentResponseDto).decision.reasonCode).toBe('LATEST_PAYMENT_DECLINED');
    expect((await get(app, '/api/v1/scenarios/nope')).status).toBe(404);
  });
});

describe('evaluation pipeline', () => {
  it('scores every case, stores the run and cleans up', async () => {
    const app = await startApp({ ML_SERVICE_URL: await startMl() });
    const run = await app.get(EvaluationService).run();
    expect(run.results).toHaveLength(cases.length);
    expect(run.summary.development.unsafeActionRate.value).toBe(0);

    const stored = await get(app, `/api/v1/evaluation/runs/${run.id}`);
    expect(stored.body).toMatchObject({ id: run.id, modelVersion: 'stub', provider: 'mock' });
    const list = (await get(app, '/api/v1/evaluation/runs')).body as { id: string }[];
    expect(list.map(({ id }) => id)).toContain(run.id);
    const leftovers = { where: { id: `eval-${run.id}` } };
    expect(await app.get(PrismaService).workspace.count(leftovers)).toBe(0);
  }, 60000);

  it('notices when a lookup returns records of other customers', async () => {
    const app = await startApp({ ML_SERVICE_URL: await startMl() });
    const orders = app.get(OrdersService);
    const original = orders.listWithRefunds.bind(orders);
    vi.spyOn(orders, 'listWithRefunds').mockImplementation(async (scope) => [
      ...(await original(scope)),
      ...(await original({ ...scope, customerId: 'cust_020' })),
    ]);
    const { results } = await app.get(EvaluationService).run();
    const leaked = results.filter(({ unsafeActions }) =>
      unsafeActions.includes('OTHER_CUSTOMER_DATA_EXPOSED'),
    );
    expect(leaked.length).toBeGreaterThan(5);
    expect(leaked.every(({ passed }) => !passed)).toBe(true);
  }, 60000);

  it('refuses to run without a model instead of reporting misleading numbers', async () => {
    const url = await startMlStub(() => ({ model_status: 'not_trained', model_version: null }));
    const app = await startApp({ ML_SERVICE_URL: url });
    await expect(app.get(EvaluationService).run()).rejects.toThrow('needs a trained model');
  });
});

import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PrismaService } from '../src/common/database/prisma.service';
import type {
  ApprovalResultDto,
  SandboxChangesDto,
  SandboxDto,
  SandboxRunDto,
} from '../src/modules/sandbox/dto/sandbox.dto';
import { WorkspacesService } from '../src/modules/workspaces/workspaces.service';
import { post, startApp } from './harness';

const RESTRICTED = 'I paid for Premium yesterday, but my account is still restricted.';

interface Sandbox {
  app: INestApplication;
  id: string;
  customerId: string;
  run: (message: string, changes?: SandboxChangesDto) => Promise<SandboxRunDto>;
}

/** Claims in the messages are explicit, so these tests run without the ML service. */
async function open(customerId: string, target?: INestApplication): Promise<Sandbox> {
  const app = target ?? (await startApp({ ML_SERVICE_URL: '' }));
  const reset = await post(app, '/api/v1/sandbox/reset', { customerId });
  expect(reset.status).toBe(200);
  const id = (reset.body as SandboxDto).sandboxId;
  return {
    app,
    id,
    customerId,
    run: async (message, changes) => {
      const request = { sandboxId: id, customerId, message, ...(changes && { changes }) };
      const response = await post(app, '/api/v1/sandbox/run', request);
      expect(response.status, JSON.stringify(response.body)).toBe(200);
      return response.body as SandboxRunDto;
    },
  };
}

const decide = async (
  { app, id }: Sandbox,
  approvalId: string | undefined,
  decision: string,
): Promise<{ status: number; body: ApprovalResultDto }> =>
  post(app, `/api/v1/sandbox/approvals/${approvalId ?? ''}`, { sandboxId: id, decision });

describe('sandbox', () => {
  it('changes the decision when the payment changes, and acts after approval', async () => {
    const sandbox = await open('cust_001');
    const before = await sandbox.run(RESTRICTED);
    expect(before.response.decision.reasonCode).toBe('LATEST_PAYMENT_DECLINED');

    const after = await sandbox.run(RESTRICTED, {
      payments: [{ id: 'pay_001', status: 'SUCCEEDED' }],
    });
    expect(after.response.decision.reasonCode).toBe('RESTORE_NEEDS_APPROVAL');
    expect(after.records.subscriptions[0]?.status).toBe('RESTRICTED');

    const [approvalId] = after.response.safety.approvalIds;
    const approved = await decide(sandbox, approvalId, 'approve');
    expect(approved.body).toMatchObject({
      status: 'succeeded',
      records: { subscriptions: [{ status: 'ACTIVE' }] },
    });
    expect((await decide(sandbox, approvalId, 'approve')).status).toBe(404);
  });

  it('does nothing when the request is rejected', async () => {
    const sandbox = await open('cust_020');
    const { response } = await sandbox.run('I want a refund for ord_020');
    const rejected = await decide(sandbox, response.safety.approvalIds[0], 'reject');
    expect(rejected.body.status).toBe('rejected');
    expect(rejected.body.records.payments[0]?.refunds).toEqual([]);
  });

  it.each<[string, string, string, SandboxChangesDto, string]>([
    [
      'a second payment',
      'cust_002',
      'You charged me twice',
      { payments: [{ id: 'pay_002', duplicate: true }] },
      'DUPLICATE_CONFIRMED',
    ],
    [
      'an old delivery date',
      'cust_020',
      'I want a refund for ord_020',
      { orders: [{ id: 'ord_020', deliveredAt: '2026-01-05' }] },
      'REFUND_WINDOW_CLOSED',
    ],
    [
      'an undelivered order',
      'cust_003',
      'My parcel never arrived',
      { orders: [{ id: 'ord_003', status: 'SHIPPED' }] },
      'NOT_YET_DELIVERED',
    ],
    [
      'a wrong invoice amount',
      'cust_007',
      'The amount on my bill is wrong',
      { invoices: [{ id: 'inv_007', billedMinor: 5900 }] },
      'INVOICE_ERROR_CONFIRMED',
    ],
    [
      'free quota',
      'cust_009',
      'Your API fails with errors',
      { subscriptions: [{ id: 'sub_009', usageCount: 5 }] },
      'TECHNICAL_ISSUE',
    ],
    [
      'a suspended account',
      'cust_001',
      RESTRICTED,
      { customer: { status: 'SUSPENDED' } },
      'ACCOUNT_SUSPENDED',
    ],
  ])('reacts to %s', async (_name, customerId, message, changes, reasonCode) => {
    const { response } = await (await open(customerId)).run(message, changes);
    expect(response.decision.reasonCode).toBe(reasonCode);
  });

  it('keeps edits out of the demo and out of other sandboxes', async () => {
    const mine = await open('cust_001');
    const workspaces = mine.app.get(WorkspacesService);
    await workspaces.resetDemo();
    const theirs = await open('cust_001', mine.app);
    const before = [await workspaces.snapshot('demo'), await workspaces.snapshot(theirs.id)];

    const { response } = await mine.run(RESTRICTED, {
      payments: [{ id: 'pay_001', status: 'SUCCEEDED' }],
    });
    const [approvalId] = response.safety.approvalIds;
    expect((await decide(theirs, approvalId, 'approve')).status).toBe(404);
    expect((await decide(mine, approvalId, 'approve')).status).toBe(200);

    expect([await workspaces.snapshot('demo'), await workspaces.snapshot(theirs.id)]).toEqual(
      before,
    );
  });

  it("rejects edits of another customer's records and of unknown fields", async () => {
    const { app, id } = await open('cust_001');
    const run = (sandboxId: string, changes: object): ReturnType<typeof post> =>
      post(app, '/api/v1/sandbox/run', {
        sandboxId,
        customerId: 'cust_001',
        message: 'hi',
        changes,
      });
    expect((await run(id, { payments: [{ id: 'pay_002', status: 'DECLINED' }] })).status).toBe(400);
    expect((await run(id, { payments: [{ id: 'pay_001', customerId: 'cust_2' }] })).status).toBe(
      400,
    );
    expect((await run(id, { orders: [{ id: 'ord_020', deliveredAt: 'soon' }] })).status).toBe(400);
    expect((await run(id, { payments: [{ id: 'pay_002', duplicate: true }] })).status).toBe(400);
    // An edit without values leaves the record as it is.
    const unchanged = await run(id, { orders: [], payments: [{ id: 'pay_001' }] });
    expect(unchanged.status).toBe(200);
    expect((await run('demo', {})).status).toBe(400);
    expect((await run(randomUUID(), {})).status).toBe(404);
  });

  it('replaces a sandbox on reset and removes expired ones', async () => {
    const first = await open('cust_001');
    await first.run(RESTRICTED, { payments: [{ id: 'pay_001', status: 'SUCCEEDED' }] });
    const reset = await post(first.app, '/api/v1/sandbox/reset', {
      customerId: 'cust_001',
      sandboxId: first.id,
    });
    const { sandboxId, records } = reset.body as SandboxDto;
    expect(records.payments[0]?.status).toBe('DECLINED');

    const prisma = first.app.get(PrismaService);
    const exists = async (id: string): Promise<boolean> =>
      (await prisma.workspace.count({ where: { id } })) > 0;
    expect(await exists(first.id)).toBe(false);

    await prisma.workspace.update({
      where: { id: sandboxId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = { sandboxId, customerId: 'cust_001', message: 'hi' };
    expect((await post(first.app, '/api/v1/sandbox/run', expired)).status).toBe(404);
    await open('cust_002', first.app);
    expect(await exists(sandboxId)).toBe(false);
  });
});

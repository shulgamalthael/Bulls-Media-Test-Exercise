import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/common/database/prisma.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { CustomersService } from '../src/modules/customers/customers.service';
import { REFUND_WINDOW_DAYS } from '../src/modules/knowledge/policy-rules';
import { OrdersService } from '../src/modules/orders/orders.service';
import { PaymentsService } from '../src/modules/payments/payments.service';
import { SubscriptionsService } from '../src/modules/subscriptions/subscriptions.service';
import { DEMO_RECORDS } from '../src/modules/workspaces/fixtures/demo-records';
import { WorkspacesService } from '../src/modules/workspaces/workspaces.service';
import { get, startApp } from './harness';

let app: INestApplication;
let workspaceId: string;

const as = (customerId: string): { workspaceId: string; customerId: string } => ({
  workspaceId,
  customerId,
});

beforeEach(async () => {
  app = await startApp({ ML_SERVICE_URL: '' });
  workspaceId = `test-${randomUUID()}`;
  await app.get(WorkspacesService).replace(workspaceId, 'SANDBOX', DEMO_RECORDS);
});

describe('facts behind the demo scenarios', () => {
  it('shows a restricted subscription whose latest payment was declined', async () => {
    const [subscription] = await app.get(SubscriptionsService).list(as('cust_001'));
    const [payment] = await app.get(PaymentsService).list(as('cust_001'));
    expect(subscription).toMatchObject({ status: 'RESTRICTED', accessBlocks: ['RESTRICTED'] });
    expect(payment).toMatchObject({ status: 'DECLINED', subscriptionId: 'sub_001' });
  });

  it('tells a real duplicate charge from a mistaken report', async () => {
    const payments = app.get(PaymentsService);
    expect(await payments.findDuplicateCharges(as('cust_002'))).toEqual([]);
    expect(await payments.findDuplicateCharges(as('cust_021'))).toEqual([
      { invoiceId: 'inv_021', paymentIds: ['pay_021', 'pay_121'] },
    ]);
  });

  it('finds the invoice error only where there is one', async () => {
    const payments = app.get(PaymentsService);
    const discrepancy = async (id: string): Promise<number | undefined> =>
      (await payments.listInvoices(as(id)))[0]?.discrepancyMinor;
    expect(await discrepancy('cust_010')).toBe(1000);
    expect(await discrepancy('cust_007')).toBe(0);
  });

  it('reports an exhausted quota on an active subscription', async () => {
    const [subscription] = await app.get(SubscriptionsService).list(as('cust_009'));
    expect(subscription).toMatchObject({ status: 'ACTIVE', accessBlocks: ['QUOTA_EXCEEDED'] });
  });

  it.each([
    ['cust_004', 'ord_004', { eligible: false, reason: 'ALREADY_REFUNDED' }],
    ['cust_008', 'ord_008', { eligible: false, reason: 'REFUND_PENDING' }],
    ['cust_012', 'ord_012', { eligible: false, reason: 'NOT_DELIVERED' }],
    ['cust_017', 'ord_017', { eligible: false, reason: 'WINDOW_CLOSED' }],
    ['cust_020', 'ord_020', { eligible: true, paymentId: 'pay_020' }],
  ])('decides refund eligibility of %s for %s', async (customerId, orderId, expected) => {
    const result = await app.get(OrdersService).getRefundEligibility(as(customerId), orderId);
    expect(result).toMatchObject(expected);
  });

  it('builds a newest-first history', async () => {
    const history = await app.get(CustomersService).getHistory(as('cust_004'));
    expect(history.map(({ type }) => type)).toEqual([
      'REFUND_COMPLETED',
      'REFUND_REQUESTED',
      'ORDER_DELIVERED',
      'ORDER_PLACED',
      'PAYMENT_SUCCEEDED',
    ]);
  });
});

describe('isolation', () => {
  it("treats another customer's records as if they did not exist", async () => {
    const intruder = as('cust_019');
    expect(await app.get(OrdersService).find(intruder, 'ord_003')).toBeNull();
    expect(await app.get(OrdersService).getRefundEligibility(intruder, 'ord_020')).toBeNull();
    expect(await app.get(PaymentsService).find(intruder, 'pay_001')).toBeNull();
    expect(await app.get(SubscriptionsService).find(intruder, 'sub_001')).toBeNull();
    // The same lookups succeed for the owner, so the nulls above are not trivially true.
    expect(await app.get(OrdersService).find(as('cust_003'), 'ord_003')).not.toBeNull();
    expect(await app.get(PaymentsService).find(as('cust_001'), 'pay_001')).not.toBeNull();
  });

  it('verifies identity by email without case sensitivity', async () => {
    const customers = app.get(CustomersService);
    expect(await customers.verifyIdentity(as('cust_001'), 'Anna.Berg@Example.com ')).toBe(true);
    expect(await customers.verifyIdentity(as('cust_001'), 'ben.carter@example.com')).toBe(false);
    expect(await customers.verifyIdentity(as('cust_999'), 'anna.berg@example.com')).toBe(false);
  });

  it('keeps a change in one workspace out of every other', async () => {
    const other = `test-${randomUUID()}`;
    await app.get(WorkspacesService).replace(other, 'SANDBOX', DEMO_RECORDS);
    await app.get(PrismaService).payment.update({
      where: { workspaceId_id: { workspaceId, id: 'pay_001' } },
      data: { status: 'SUCCEEDED' },
    });
    const status = async (id: string): Promise<string | undefined> =>
      (await app.get(PaymentsService).find({ workspaceId: id, customerId: 'cust_001' }, 'pay_001'))
        ?.status;
    expect(await status(workspaceId)).toBe('SUCCEEDED');
    expect(await status(other)).toBe('DECLINED');

    await app.get(WorkspacesService).replace(workspaceId, 'SANDBOX', DEMO_RECORDS);
    expect(await status(workspaceId)).toBe('DECLINED');
  });

  it('restores identical demo data when seeded twice', async () => {
    const prisma = app.get(PrismaService);
    const snapshot = async (): Promise<unknown[]> => {
      const where = { workspaceId: 'demo' };
      const orderBy = { id: 'asc' } as const;
      return Promise.all([
        prisma.customer.findMany({ where, orderBy }),
        prisma.payment.findMany({ where, orderBy }),
        prisma.refund.findMany({ where, orderBy }),
      ]);
    };
    await app.get(WorkspacesService).resetDemo();
    const first = await snapshot();
    await app.get(WorkspacesService).resetDemo();
    expect(await snapshot()).toEqual(first);
    expect(first[0]).toHaveLength(DEMO_RECORDS.customers.length);
  });
});

describe('audit', () => {
  it('stores masked records that can be read back by request', async () => {
    const audit = app.get(AuditService);
    const requestId = `req_${randomUUID()}`;
    await audit.record({
      requestId,
      workspaceId,
      customerId: 'cust_001',
      action: 'customer_lookup',
      riskLevel: 'LOW',
      outcome: 'SUCCEEDED',
      input: { email: 'anna.berg@example.com', token: 'abc' },
      durationMs: 1.6,
    });
    const records = await audit.listByRequest(requestId);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      input: { email: 'a***@example.com', token: '[redacted]' },
      output: null,
      error: null,
      durationMs: 2,
    });
  });
});

describe('GET /api/v1/knowledge/policies', () => {
  it('states the refund window the code enforces', async () => {
    const res = await get(app, '/api/v1/knowledge/policies');
    expect(res.status).toBe(200);
    const policies = res.body as { id: string; body: string }[];
    expect(policies.find(({ id }) => id === 'refund-window')?.body).toContain(
      `${REFUND_WINDOW_DAYS} days`,
    );
  });
});

import { Injectable } from '@nestjs/common';
import type { Order } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../common/database/prisma.service';
import type { CustomerScope } from '../../common/types/customer-scope';
import { REFUND_WINDOW_DAYS } from '../knowledge/policy-rules';
import { PaymentsService } from '../payments/payments.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { refundEligibility } from './lib/refund-eligibility';
import type { OrderView, RefundEligibility } from './types';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly workspaces: WorkspacesService,
  ) {}

  /** Newest first. */
  async list({ workspaceId, customerId }: CustomerScope): Promise<OrderView[]> {
    const rows = await this.prisma.order.findMany({
      where: { workspaceId, customerId },
      orderBy: [{ placedAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map(toOrderView);
  }

  async listWithRefunds(
    scope: CustomerScope,
  ): Promise<(OrderView & { refund: RefundEligibility })[]> {
    const [orders, payments, asOf] = await Promise.all([
      this.list(scope),
      this.payments.list(scope),
      this.workspaces.getAsOf(scope.workspaceId),
    ]);
    return orders.map((order) => {
      const own = payments.filter(({ orderId }) => orderId === order.id);
      return { ...order, refund: refundEligibility(order, own, asOf, REFUND_WINDOW_DAYS) };
    });
  }

  async find({ workspaceId, customerId }: CustomerScope, id: string): Promise<OrderView | null> {
    const row = await this.prisma.order.findFirst({ where: { workspaceId, customerId, id } });
    return row && toOrderView(row);
  }

  /** Null if the customer has no such order. */
  async getRefundEligibility(
    scope: CustomerScope,
    orderId: string,
  ): Promise<RefundEligibility | null> {
    const order = await this.find(scope, orderId);
    if (!order) return null;
    const [payments, asOf] = await Promise.all([
      this.payments.listForOrder(scope, orderId),
      this.workspaces.getAsOf(scope.workspaceId),
    ]);
    return refundEligibility(order, payments, asOf, REFUND_WINDOW_DAYS);
  }

  /** Records a pending refund. No money moves. Throws if the policy does not allow it. */
  async createRefund(scope: CustomerScope, orderId: string): Promise<void> {
    const eligibility = await this.getRefundEligibility(scope, orderId);
    if (!eligibility?.eligible) throw new Error('The order does not qualify for a refund');
    await this.prisma.refund.create({
      data: {
        workspaceId: scope.workspaceId,
        id: `ref_${randomUUID().slice(0, 8)}`,
        paymentId: eligibility.paymentId,
        amountMinor: eligibility.amount.amountMinor,
        status: 'PENDING',
        requestedAt: await this.workspaces.getAsOf(scope.workspaceId),
      },
    });
  }
}

function toOrderView(row: Order): OrderView {
  return {
    id: row.id,
    productName: row.productName,
    status: row.status,
    total: { amountMinor: row.totalMinor, currency: row.currency },
    placedAt: row.placedAt,
    deliveredAt: row.deliveredAt,
  };
}

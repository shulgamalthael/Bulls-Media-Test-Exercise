import { Injectable } from '@nestjs/common';
import type { Subscription } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import type { CustomerScope } from '../../common/types/customer-scope';
import { PaymentsService } from '../payments/payments.service';
import { accessBlocks } from './lib/access-blocks';
import type { SubscriptionView } from './types';

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  async list({ workspaceId, customerId }: CustomerScope): Promise<SubscriptionView[]> {
    const rows = await this.prisma.subscription.findMany({
      where: { workspaceId, customerId },
      orderBy: { id: 'asc' },
    });
    return rows.map(toSubscriptionView);
  }

  async find(
    { workspaceId, customerId }: CustomerScope,
    id: string,
  ): Promise<SubscriptionView | null> {
    const row = await this.prisma.subscription.findFirst({
      where: { workspaceId, customerId, id },
    });
    return row && toSubscriptionView(row);
  }

  /** Why a restriction may not be lifted, or null if it may. */
  async findRestoreObjection(scope: CustomerScope, id: string): Promise<string | null> {
    const subscription = await this.find(scope, id);
    if (!subscription) return 'The customer has no such subscription';
    if (subscription.status !== 'RESTRICTED') return 'The subscription is not restricted';
    const latest = (await this.payments.list(scope)).find((item) => item.subscriptionId === id);
    return latest?.status === 'SUCCEEDED' ? null : 'The latest payment did not succeed';
  }

  /** Lifts a restriction. Throws if the policy does not allow it. */
  async restore(scope: CustomerScope, id: string): Promise<void> {
    const objection = await this.findRestoreObjection(scope, id);
    if (objection !== null) throw new Error(objection);
    await this.prisma.subscription.update({
      where: { workspaceId_id: { workspaceId: scope.workspaceId, id } },
      data: { status: 'ACTIVE', restrictionReason: null },
    });
  }
}

function toSubscriptionView(row: Subscription): SubscriptionView {
  const usage = { count: row.usageCount, quota: row.usageQuota };
  return {
    id: row.id,
    plan: row.plan,
    status: row.status,
    restrictionReason: row.restrictionReason,
    autoRenew: row.autoRenew,
    renewsAt: row.renewsAt,
    usage,
    accessBlocks: accessBlocks({ status: row.status, usage }),
  };
}

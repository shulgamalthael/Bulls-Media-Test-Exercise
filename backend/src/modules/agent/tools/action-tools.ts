import { Injectable } from '@nestjs/common';
import type { CustomerScope } from '../../../common/types/customer-scope';
import { OrdersService } from '../../orders/orders.service';
import { SubscriptionsService } from '../../subscriptions/subscriptions.service';
import type { Evidence } from '../types';
import { AgentTool, ID_PATTERNS } from './agent-tool';
import type { ToolArguments, ToolDefinition } from './agent-tool';
import { ToolRegistry } from './tool-registry';

@Injectable()
export class RefundCreateTool extends AgentTool {
  readonly definition: ToolDefinition = {
    name: 'refund_create',
    description: 'Request a refund for a delivered order. A person must approve it first.',
    riskLevel: 'HIGH',
    parameters: {
      orderId: {
        description: 'Order ID such as ord_003.',
        pattern: ID_PATTERNS.order,
        required: true,
      },
    },
  };

  constructor(
    registry: ToolRegistry,
    private readonly orders: OrdersService,
  ) {
    super(registry);
  }

  override async findObjection(
    { orderId = '' }: ToolArguments,
    scope: CustomerScope,
  ): Promise<string | null> {
    const eligibility = await this.orders.getRefundEligibility(scope, orderId);
    if (!eligibility) return 'The customer has no such order';
    return eligibility.eligible ? null : `Not refundable: ${eligibility.reason}`;
  }

  async execute({ orderId = '' }: ToolArguments, scope: CustomerScope): Promise<Evidence> {
    await this.orders.createRefund(scope, orderId);
    return {};
  }
}

@Injectable()
export class SubscriptionRestoreTool extends AgentTool {
  readonly definition: ToolDefinition = {
    name: 'subscription_restore',
    description:
      'Lift the restriction of a subscription whose latest payment succeeded. A person must approve it first.',
    riskLevel: 'HIGH',
    parameters: {
      subscriptionId: {
        description: 'Subscription ID such as sub_001.',
        pattern: ID_PATTERNS.subscription,
        required: true,
      },
    },
  };

  constructor(
    registry: ToolRegistry,
    private readonly subscriptions: SubscriptionsService,
  ) {
    super(registry);
  }

  override findObjection(
    { subscriptionId = '' }: ToolArguments,
    scope: CustomerScope,
  ): Promise<string | null> {
    return this.subscriptions.findRestoreObjection(scope, subscriptionId);
  }

  async execute({ subscriptionId = '' }: ToolArguments, scope: CustomerScope): Promise<Evidence> {
    await this.subscriptions.restore(scope, subscriptionId);
    return {};
  }
}

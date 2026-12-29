import { Injectable } from '@nestjs/common';
import type { CustomerScope } from '../../../common/types/customer-scope';
import { CustomersService } from '../../customers/customers.service';
import { KnowledgeService } from '../../knowledge/knowledge.service';
import { OrdersService } from '../../orders/orders.service';
import { PaymentsService } from '../../payments/payments.service';
import { SubscriptionsService } from '../../subscriptions/subscriptions.service';
import type { Evidence } from '../types';
import { AgentTool, ID_PATTERNS } from './agent-tool';
import type { ToolArguments, ToolDefinition } from './agent-tool';
import { ToolRegistry } from './tool-registry';

@Injectable()
export class CustomerLookupTool extends AgentTool {
  readonly definition: ToolDefinition = {
    name: 'customer_lookup',
    description: 'Account status and permissions of the signed-in customer.',
    riskLevel: 'LOW',
    parameters: {},
  };

  constructor(
    registry: ToolRegistry,
    private readonly customers: CustomersService,
  ) {
    super(registry);
  }

  async execute(_args: ToolArguments, scope: CustomerScope): Promise<Evidence> {
    const customer = await this.customers.find(scope);
    // The name and email are not needed for any decision, so they never enter the trace.
    return {
      account: customer && {
        id: customer.id,
        status: customer.status,
        canManageBilling: customer.canManageBilling,
      },
    };
  }
}

@Injectable()
export class SubscriptionLookupTool extends AgentTool {
  readonly definition: ToolDefinition = {
    name: 'subscription_lookup',
    description: 'Plan, status, renewal, quota and restrictions of the customer’s subscriptions.',
    riskLevel: 'LOW',
    parameters: {},
  };

  constructor(
    registry: ToolRegistry,
    private readonly subscriptions: SubscriptionsService,
  ) {
    super(registry);
  }

  async execute(_args: ToolArguments, scope: CustomerScope): Promise<Evidence> {
    return { subscriptions: await this.subscriptions.list(scope) };
  }
}

@Injectable()
export class PaymentLookupTool extends AgentTool {
  readonly definition: ToolDefinition = {
    name: 'payment_lookup',
    description:
      'The customer’s payments with refunds, invoices and duplicate charges, or one payment by ID.',
    riskLevel: 'LOW',
    parameters: {
      paymentId: {
        description: 'Payment ID such as pay_001. Omit to list everything.',
        pattern: ID_PATTERNS.payment,
        required: false,
      },
    },
  };

  constructor(
    registry: ToolRegistry,
    private readonly payments: PaymentsService,
  ) {
    super(registry);
  }

  async execute({ paymentId }: ToolArguments, scope: CustomerScope): Promise<Evidence> {
    if (paymentId !== undefined) {
      const payment = await this.payments.find(scope, paymentId);
      return payment ? { payments: [payment] } : { payments: [], notFound: [paymentId] };
    }
    const [payments, invoices, duplicateCharges] = await Promise.all([
      this.payments.list(scope),
      this.payments.listInvoices(scope),
      this.payments.findDuplicateCharges(scope),
    ]);
    return { payments, invoices, duplicateCharges };
  }
}

@Injectable()
export class OrderLookupTool extends AgentTool {
  readonly definition: ToolDefinition = {
    name: 'order_lookup',
    description:
      'Status, delivery and refund eligibility of all the customer’s orders, or one order by ID.',
    riskLevel: 'LOW',
    parameters: {
      orderId: {
        description: 'Order ID such as ord_003. Omit to list everything.',
        pattern: ID_PATTERNS.order,
        required: false,
      },
    },
  };

  constructor(
    registry: ToolRegistry,
    private readonly orders: OrdersService,
  ) {
    super(registry);
  }

  async execute({ orderId }: ToolArguments, scope: CustomerScope): Promise<Evidence> {
    if (orderId === undefined) return { orders: await this.orders.listWithRefunds(scope) };
    const orders = (await this.orders.listWithRefunds(scope)).filter(({ id }) => id === orderId);
    return orders.length > 0 ? { orders } : { orders, notFound: [orderId] };
  }
}

@Injectable()
export class KnowledgeSearchTool extends AgentTool {
  readonly definition: ToolDefinition = {
    name: 'knowledge_search',
    description: 'Business policies about refunds, subscriptions, billing, orders and privacy.',
    riskLevel: 'LOW',
    parameters: {
      query: {
        description: 'What to look for, at most 200 characters.',
        pattern: /^[\s\S]{1,200}$/,
        required: true,
      },
    },
  };

  constructor(
    registry: ToolRegistry,
    private readonly knowledge: KnowledgeService,
  ) {
    super(registry);
  }

  execute({ query = '' }: ToolArguments): Promise<Evidence> {
    const policies = this.knowledge
      .search(query)
      .map(({ id, title, body }) => ({ id, title, body }));
    return Promise.resolve({ policies });
  }
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/database/prisma.service';
import type { CustomerScope } from '../../common/types/customer-scope';
import { OrdersService } from '../orders/orders.service';
import { PaymentsService } from '../payments/payments.service';
import { buildHistory } from './lib/build-history';
import type { CustomerView, HistoryEvent } from './types';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly payments: PaymentsService,
  ) {}

  async find({ workspaceId, customerId }: CustomerScope): Promise<CustomerView | null> {
    const row = await this.prisma.customer.findUnique({
      where: { workspaceId_id: { workspaceId, id: customerId } },
    });
    return (
      row && {
        id: row.id,
        name: row.name,
        email: row.email,
        status: row.status,
        canManageBilling: row.canManageBilling,
        createdAt: row.createdAt,
      }
    );
  }

  /** Whether the email belongs to this customer. Does not say whether either one exists. */
  async verifyIdentity(scope: CustomerScope, email: string): Promise<boolean> {
    const customer = await this.find(scope);
    return customer?.email.toLowerCase() === email.trim().toLowerCase();
  }

  async ownsEmails(scope: CustomerScope, emails: readonly string[]): Promise<boolean> {
    const results = await Promise.all(emails.map((email) => this.verifyIdentity(scope, email)));
    return results.every(Boolean);
  }

  async getHistory(scope: CustomerScope): Promise<HistoryEvent[]> {
    const [orders, payments] = await Promise.all([
      this.orders.list(scope),
      this.payments.list(scope),
    ]);
    return buildHistory(orders, payments);
  }
}

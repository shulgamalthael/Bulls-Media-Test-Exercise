import { Injectable } from '@nestjs/common';
import type { CustomerScope } from '../../common/types/customer-scope';
import { CustomersService } from '../customers/customers.service';
import { OrdersService } from '../orders/orders.service';
import { PaymentsService } from '../payments/payments.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import type { BusinessRecordsDto } from './records.dto';

/** Everything on file about one synthetic customer, for display in the lab. */
@Injectable()
export class RecordsService {
  constructor(
    private readonly customers: CustomersService,
    private readonly subscriptions: SubscriptionsService,
    private readonly orders: OrdersService,
    private readonly payments: PaymentsService,
  ) {}

  async get(scope: CustomerScope): Promise<BusinessRecordsDto> {
    const [customer, subscriptions, orders, invoices, payments] = await Promise.all([
      this.customers.find(scope),
      this.subscriptions.list(scope),
      this.orders.list(scope),
      this.payments.listInvoices(scope),
      this.payments.list(scope),
    ]);
    return {
      customer: customer && {
        id: customer.id,
        name: customer.name,
        status: customer.status,
        canManageBilling: customer.canManageBilling,
      },
      subscriptions,
      orders,
      invoices,
      payments,
    };
  }
}

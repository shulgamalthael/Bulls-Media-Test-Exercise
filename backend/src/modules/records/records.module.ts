import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module';
import { OrdersModule } from '../orders/orders.module';
import { PaymentsModule } from '../payments/payments.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { RecordsService } from './records.service';

@Module({
  imports: [CustomersModule, OrdersModule, PaymentsModule, SubscriptionsModule],
  providers: [RecordsService],
  exports: [RecordsService],
})
export class RecordsModule {}

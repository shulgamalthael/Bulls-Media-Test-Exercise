import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import { PaymentsModule } from '../payments/payments.module';
import { CustomersService } from './customers.service';

@Module({
  imports: [OrdersModule, PaymentsModule],
  providers: [CustomersService],
  exports: [CustomersService],
})
export class CustomersModule {}

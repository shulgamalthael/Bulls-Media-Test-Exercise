import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { OrdersService } from './orders.service';

@Module({
  imports: [PaymentsModule, WorkspacesModule],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}

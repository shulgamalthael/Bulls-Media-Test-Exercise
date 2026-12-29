import { ApiProperty } from '@nestjs/swagger';
import type { OrderView } from '../orders/types';
import type { InvoiceView, PaymentView } from '../payments/types';
import type { SubscriptionView } from '../subscriptions/types';

export class BusinessRecordsDto {
  @ApiProperty({ type: 'object', additionalProperties: true, nullable: true })
  customer!: { id: string; name: string; status: string; canManageBilling: boolean } | null;

  @ApiProperty({ type: [Object] })
  subscriptions!: SubscriptionView[];

  @ApiProperty({ type: [Object] })
  orders!: OrderView[];

  @ApiProperty({ type: [Object] })
  invoices!: InvoiceView[];

  @ApiProperty({ type: [Object] })
  payments!: PaymentView[];
}

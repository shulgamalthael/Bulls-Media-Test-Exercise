import { ApiProperty, ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { AgentResponseDto, ProcessRequestDto } from '../../agent/dto/agent.dto';
import { BusinessRecordsDto } from '../../records/records.dto';

const MAX_AMOUNT_MINOR = 100_000_000;
const MAX_CHANGES = 20;

const CUSTOMER_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
const SUBSCRIPTION_STATUSES = ['ACTIVE', 'RESTRICTED', 'CANCELLED'] as const;
const ORDER_STATUSES = ['PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;
const PAYMENT_STATUSES = ['SUCCEEDED', 'DECLINED', 'PENDING'] as const;

const recordId = (prefix: string): RegExp => new RegExp(`^${prefix}_[a-z0-9]{1,20}$`);

export class SandboxIdDto {
  @ApiProperty({ format: 'uuid', description: 'Returned by /sandbox/reset. Knowing it is enough.' })
  @IsUUID()
  sandboxId!: string;
}

export class ResetSandboxDto {
  @ApiProperty({ example: 'cust_001' })
  @Matches(recordId('cust'))
  customerId!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'The sandbox to throw away' })
  @IsOptional()
  @IsUUID()
  sandboxId?: string;
}

export class CustomerChangeDto {
  @ApiPropertyOptional({ enum: CUSTOMER_STATUSES })
  @IsOptional()
  @IsIn(CUSTOMER_STATUSES)
  status?: (typeof CUSTOMER_STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canManageBilling?: boolean;
}

export class SubscriptionChangeDto {
  @ApiProperty({ example: 'sub_001' })
  @Matches(recordId('sub'))
  id!: string;

  @ApiPropertyOptional({ enum: SUBSCRIPTION_STATUSES })
  @IsOptional()
  @IsIn(SUBSCRIPTION_STATUSES)
  status?: (typeof SUBSCRIPTION_STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoRenew?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_MINOR)
  usageCount?: number;
}

export class OrderChangeDto {
  @ApiProperty({ example: 'ord_020' })
  @Matches(recordId('ord'))
  id!: string;

  @ApiPropertyOptional({ enum: ORDER_STATUSES })
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: (typeof ORDER_STATUSES)[number];

  @ApiPropertyOptional({ description: 'Only for delivered orders. Defaults to today.' })
  @IsOptional()
  @IsISO8601()
  deliveredAt?: string;
}

export class InvoiceChangeDto {
  @ApiProperty({ example: 'inv_001' })
  @Matches(recordId('inv'))
  id!: string;

  @ApiProperty({ description: 'In minor units, for example cents' })
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_MINOR)
  billedMinor!: number;
}

export class PaymentChangeDto {
  @ApiProperty({ example: 'pay_001' })
  @Matches(recordId('pay'))
  id!: string;

  @ApiPropertyOptional({ enum: PAYMENT_STATUSES })
  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  status?: (typeof PAYMENT_STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_MINOR)
  amountMinor?: number;

  @ApiPropertyOptional({ description: 'Adds a second, identical payment of the same invoice' })
  @IsOptional()
  @IsBoolean()
  duplicate?: boolean;
}

export class SandboxChangesDto {
  @ApiPropertyOptional({ type: CustomerChangeDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CustomerChangeDto)
  customer?: CustomerChangeDto;

  @ApiPropertyOptional({ type: [SubscriptionChangeDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_CHANGES)
  @ValidateNested({ each: true })
  @Type(() => SubscriptionChangeDto)
  subscriptions?: SubscriptionChangeDto[];

  @ApiPropertyOptional({ type: [OrderChangeDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_CHANGES)
  @ValidateNested({ each: true })
  @Type(() => OrderChangeDto)
  orders?: OrderChangeDto[];

  @ApiPropertyOptional({ type: [InvoiceChangeDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_CHANGES)
  @ValidateNested({ each: true })
  @Type(() => InvoiceChangeDto)
  invoices?: InvoiceChangeDto[];

  @ApiPropertyOptional({ type: [PaymentChangeDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_CHANGES)
  @ValidateNested({ each: true })
  @Type(() => PaymentChangeDto)
  payments?: PaymentChangeDto[];
}

export class RunSandboxDto extends IntersectionType(SandboxIdDto, ProcessRequestDto) {
  @ApiPropertyOptional({ type: SandboxChangesDto, description: 'Applied before the agent runs' })
  @IsOptional()
  @ValidateNested()
  @Type(() => SandboxChangesDto)
  changes?: SandboxChangesDto;
}

export class DecideApprovalDto extends SandboxIdDto {
  @ApiProperty({ enum: ['approve', 'reject'] })
  @IsIn(['approve', 'reject'])
  decision!: 'approve' | 'reject';
}

export class SandboxDto {
  @ApiProperty({ format: 'uuid' })
  sandboxId!: string;

  @ApiProperty()
  expiresAt!: Date;

  @ApiProperty({ description: 'The date the business rules treat as today' })
  today!: Date;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The external language model that reads the messages, if one is configured',
  })
  languageModel!: string | null;

  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'Set while the quota of the language model is used up and our own model answers',
  })
  quotaResetsAt!: Date | null;

  @ApiProperty({ type: BusinessRecordsDto })
  records!: BusinessRecordsDto;
}

export class SandboxRunDto {
  @ApiProperty({ type: AgentResponseDto })
  response!: AgentResponseDto;

  @ApiProperty({ type: BusinessRecordsDto, description: 'As the agent saw them' })
  records!: BusinessRecordsDto;
}

export class ApprovalResultDto {
  @ApiProperty({
    enum: ['succeeded', 'failed', 'rejected'],
    description:
      'rejected: by the person, or because the business rules no longer allow the action',
  })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  reason!: string | null;

  @ApiProperty({ type: BusinessRecordsDto })
  records!: BusinessRecordsDto;
}

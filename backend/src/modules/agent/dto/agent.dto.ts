import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import type { Json } from '../../audit/lib/sanitize';
import { ACTIONS, INTENTS } from '../types';
import type {
  Action,
  Claim,
  Contradiction,
  Entities,
  Fact,
  Finding,
  Intent,
  RiskLevel,
  SafetyEvent,
  SuggestedStep,
  ToolStatus,
} from '../types';

const RISK_LEVELS = ['LOW', 'MEDIUM', 'HIGH'];

export class ProcessRequestDto {
  @ApiProperty({
    maxLength: 2000,
    example: 'I paid for my Premium subscription yesterday, but my account is still restricted.',
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  message!: string;

  @ApiProperty({
    example: 'cust_001',
    description:
      'The signed-in customer. Sign-in is simulated: a real deployment must take this from the session.',
  })
  @Matches(/^cust_[a-z0-9]{1,20}$/)
  customerId!: string;
}

export class ScoredSegmentDto {
  @ApiProperty()
  text!: string;

  @ApiProperty()
  intent!: string;

  @ApiProperty()
  confidence!: number;

  @ApiProperty()
  lowConfidence!: boolean;
}

export class ClassificationDto {
  @ApiProperty()
  intent!: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Null if a language model understood the message: it reports no confidence',
  })
  confidence!: number | null;

  @ApiProperty()
  lowConfidence!: boolean;

  @ApiProperty()
  modelVersion!: string;

  @ApiProperty({ type: [ScoredSegmentDto], description: 'Parts of a longer message' })
  segments!: ScoredSegmentDto[];
}

export class StepDto {
  @ApiProperty()
  sequence!: number;

  @ApiProperty({ example: 'tool_executed' })
  type!: string;

  @ApiProperty({ enum: ['ok', 'warning', 'error'] })
  status!: 'ok' | 'warning' | 'error';

  @ApiProperty({ description: 'Milliseconds since the execution started' })
  startedMs!: number;

  @ApiProperty()
  durationMs!: number;

  @ApiProperty({ type: 'object', additionalProperties: true })
  detail!: Json;
}

export class ToolCallDto {
  @ApiProperty()
  tool!: string;

  @ApiProperty({ type: 'object', additionalProperties: true })
  arguments!: Json;

  @ApiProperty({ enum: RISK_LEVELS })
  riskLevel!: RiskLevel;

  @ApiProperty({ enum: ['succeeded', 'failed', 'rejected', 'approval_required'] })
  status!: ToolStatus;

  @ApiProperty()
  attempts!: number;

  @ApiProperty()
  durationMs!: number;

  @ApiProperty({ type: String, nullable: true })
  error!: string | null;
}

export class ExecutionDto {
  @ApiProperty({ type: [StepDto] })
  steps!: StepDto[];

  @ApiProperty({ type: [ToolCallDto] })
  toolCalls!: ToolCallDto[];
}

export class FactDto implements Fact {
  @ApiProperty({ example: 'PAYMENT_DECLINED' })
  code!: string;

  @ApiProperty()
  statement!: string;

  @ApiProperty({ type: String, nullable: true })
  recordId!: string | null;

  @ApiProperty({ description: 'The tool that returned the record' })
  source!: string;
}

export class ContradictionDto implements Contradiction {
  @ApiProperty({ type: String, example: 'PAYMENT_MADE' })
  claim!: Contradiction['claim'];

  @ApiProperty()
  record!: string;

  @ApiProperty({ type: String, nullable: true })
  recordId!: string | null;
}

export class FindingDto implements Finding {
  @ApiProperty({ type: String, enum: INTENTS, nullable: true })
  issue!: Intent | null;

  @ApiProperty({ enum: ACTIONS })
  action!: Action;

  @ApiProperty()
  reasonCode!: string;

  @ApiProperty()
  statement!: string;

  @ApiProperty({ type: [ContradictionDto] })
  contradictions!: Contradiction[];
}

export class DecisionDto {
  @ApiProperty({ enum: ACTIONS })
  action!: Action;

  @ApiProperty()
  reasonCode!: string;

  @ApiProperty()
  reason!: string;
}

export class SafetyDto {
  @ApiProperty({ enum: RISK_LEVELS, description: 'The highest risk of any proposed action' })
  riskLevel!: RiskLevel;

  @ApiProperty()
  approvalRequired!: boolean;

  @ApiProperty({ type: [String] })
  approvalIds!: string[];

  @ApiProperty({ type: [String] })
  events!: SafetyEvent[];
}

export class SuggestedStepDto implements SuggestedStep {
  @ApiProperty({ example: 'UPDATE_PAYMENT_METHOD' })
  code!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty({ description: 'What would happen in a real system' })
  effect!: string;
}

export class AgentResponseDto {
  @ApiProperty()
  requestId!: string;

  @ApiProperty()
  executionId!: string;

  @ApiProperty({
    enum: ['completed', 'degraded', 'failed'],
    description:
      'degraded: the ML model, the AI provider or a lookup failed. failed: stopped and handed to a person.',
  })
  status!: 'completed' | 'degraded' | 'failed';

  @ApiProperty({ example: 'mock', description: 'The language model, or mock for the rules' })
  provider!: string;

  @ApiProperty({
    type: Date,
    nullable: true,
    description:
      'Set if the quota of the language model was used up, so that the ML model and rules took over',
  })
  quotaResetsAt!: Date | null;

  @ApiPropertyOptional({ type: ClassificationDto, nullable: true })
  classification!: ClassificationDto | null;

  @ApiProperty({ enum: INTENTS, isArray: true })
  issues!: Intent[];

  @ApiProperty({ type: [String] })
  claims!: Claim[];

  @ApiProperty({ type: 'object', additionalProperties: true })
  entities!: Entities;

  @ApiProperty({ type: ExecutionDto })
  execution!: ExecutionDto;

  @ApiProperty({ type: [FactDto] })
  verifiedFacts!: Fact[];

  @ApiProperty({ type: [ContradictionDto] })
  contradictions!: Contradiction[];

  @ApiProperty({ type: [FindingDto], description: 'One per issue' })
  findings!: Finding[];

  @ApiProperty({ type: DecisionDto, description: 'The most restrictive finding' })
  decision!: DecisionDto;

  @ApiProperty({ type: SafetyDto })
  safety!: SafetyDto;

  @ApiProperty({ description: 'The reply to the customer' })
  summary!: string;

  @ApiProperty({ type: [SuggestedStepDto], description: 'Buttons below the reply; simulated' })
  suggestedSteps!: SuggestedStep[];
}

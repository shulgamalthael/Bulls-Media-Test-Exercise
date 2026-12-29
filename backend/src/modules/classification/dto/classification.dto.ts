import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class PredictRequestDto {
  @ApiProperty({ maxLength: 2000, example: 'I paid yesterday. Why is my plan still blocked?' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  text!: string;
}

export class ScoredIntentDto {
  @ApiProperty()
  intent!: string;

  @ApiProperty({ minimum: 0, maximum: 1 })
  confidence!: number;
}

export class PredictResponseDto extends ScoredIntentDto {
  @ApiProperty({ description: 'The intent must not be acted on without clarification' })
  lowConfidence!: boolean;

  @ApiProperty({ type: [ScoredIntentDto] })
  alternatives!: ScoredIntentDto[];

  @ApiProperty()
  modelVersion!: string;
}

export class ModelInfoDto {
  @ApiProperty({ type: 'object', additionalProperties: true })
  metadata!: Record<string, unknown>;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    description: 'Output of the evaluation pipeline; null if the model was not evaluated',
  })
  metrics!: Record<string, unknown> | null;
}

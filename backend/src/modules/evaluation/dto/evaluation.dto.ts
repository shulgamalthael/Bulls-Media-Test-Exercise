import { ApiProperty } from '@nestjs/swagger';
import type { CaseResult, EvaluationSummary } from '../types';

export class EvaluationRunSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  startedAt!: Date;

  @ApiProperty()
  finishedAt!: Date;

  @ApiProperty()
  modelVersion!: string;

  @ApiProperty({ example: 'mock' })
  provider!: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'Metrics of the development, validation, held_out and adversarial sets',
  })
  summary!: EvaluationSummary;
}

export class EvaluationRunDto extends EvaluationRunSummaryDto {
  @ApiProperty({ type: [Object], description: 'One entry per case, including failures' })
  results!: CaseResult[];
}

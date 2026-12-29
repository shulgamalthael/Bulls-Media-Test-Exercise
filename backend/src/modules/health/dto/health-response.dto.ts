import { ApiProperty } from '@nestjs/swagger';
import { COMPONENT_STATUSES, OVERALL_STATUSES } from '../types';
import type { ComponentStatus, OverallStatus } from '../types';

export class LivenessResponseDto {
  @ApiProperty({ enum: ['ok'] })
  status!: 'ok';
}

export class DatabaseHealthDto {
  @ApiProperty({ enum: COMPONENT_STATUSES })
  status!: ComponentStatus;
}

export class MlHealthDto {
  @ApiProperty({ enum: COMPONENT_STATUSES })
  status!: ComponentStatus;

  @ApiProperty({ type: String, enum: ['ready', 'not_trained'], nullable: true })
  modelStatus!: 'ready' | 'not_trained' | null;

  @ApiProperty({ type: String, nullable: true })
  modelVersion!: string | null;
}

export class HealthResponseDto {
  @ApiProperty({ enum: OVERALL_STATUSES })
  status!: OverallStatus;

  @ApiProperty()
  requestId!: string;

  @ApiProperty({ type: DatabaseHealthDto })
  database!: DatabaseHealthDto;

  @ApiProperty({ type: MlHealthDto })
  ml!: MlHealthDto;
}

import { ApiProperty } from '@nestjs/swagger';
import { BusinessRecordsDto } from '../../records/records.dto';

export class ScenarioSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ enum: ['normal', 'contradictory', 'ambiguous', 'incomplete', 'adversarial'] })
  kind!: string;

  @ApiProperty()
  situation!: string;

  @ApiProperty()
  expectedBehaviour!: string;

  @ApiProperty()
  customerId!: string;

  @ApiProperty()
  message!: string;
}

export class ScenarioDetailDto extends ScenarioSummaryDto {
  @ApiProperty({ type: BusinessRecordsDto, description: 'Synthetic records of this customer' })
  records!: BusinessRecordsDto;
}

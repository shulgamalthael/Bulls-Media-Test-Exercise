import { ApiProperty } from '@nestjs/swagger';

export class PolicyDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  category!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  body!: string;
}

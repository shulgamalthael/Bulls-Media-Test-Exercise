import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PolicyDto } from './dto/policy.dto';
import { KnowledgeService } from './knowledge.service';

@ApiTags('knowledge')
@Controller('knowledge')
export class KnowledgeController {
  constructor(private readonly knowledge: KnowledgeService) {}

  @Get('policies')
  @ApiOperation({ summary: 'The business policies the agent must follow' })
  @ApiOkResponse({ type: [PolicyDto] })
  policies(): PolicyDto[] {
    return this.knowledge
      .list()
      .map(({ id, category, title, body }) => ({ id, category, title, body }));
  }
}

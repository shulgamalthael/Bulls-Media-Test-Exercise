import { Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { requestIdOf } from '../../common/http/request-id';
import { AgentResponseDto } from '../agent/dto/agent.dto';
import { ScenarioDetailDto, ScenarioSummaryDto } from './dto/scenario.dto';
import { ScenariosService } from './scenarios.service';

@ApiTags('scenarios')
@Controller('scenarios')
export class ScenariosController {
  constructor(private readonly scenarios: ScenariosService) {}

  @Get()
  @ApiOperation({ summary: 'All prepared scenarios' })
  @ApiOkResponse({ type: [ScenarioSummaryDto] })
  list(): ScenarioSummaryDto[] {
    return this.scenarios.list();
  }

  @Get(':id')
  @ApiOperation({ summary: 'One scenario with its business records' })
  @ApiOkResponse({ type: ScenarioDetailDto })
  @ApiNotFoundResponse()
  get(@Param('id') id: string): Promise<ScenarioDetailDto> {
    return this.scenarios.get(id);
  }

  @Post(':id/run')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Run the agent on a scenario' })
  @ApiOkResponse({ type: AgentResponseDto })
  @ApiNotFoundResponse()
  run(@Param('id') id: string, @Req() request: Request): Promise<AgentResponseDto> {
    return this.scenarios.run(id, requestIdOf(request));
  }
}

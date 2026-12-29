import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { EvaluationRunDto, EvaluationRunSummaryDto } from './dto/evaluation.dto';
import { EvaluationService } from './evaluation.service';

/** Read-only. Runs are started from the command line, not by visitors. */
@ApiTags('evaluation')
@Controller('evaluation/runs')
export class EvaluationController {
  constructor(private readonly evaluation: EvaluationService) {}

  @Get()
  @ApiOperation({ summary: 'The most recent evaluation runs, newest first' })
  @ApiOkResponse({ type: [EvaluationRunSummaryDto] })
  list(): Promise<EvaluationRunSummaryDto[]> {
    return this.evaluation.list();
  }

  @Get(':id')
  @ApiOperation({ summary: 'One run with the result of every case' })
  @ApiOkResponse({ type: EvaluationRunDto })
  @ApiNotFoundResponse()
  get(@Param('id', ParseUUIDPipe) id: string): Promise<EvaluationRunDto> {
    return this.evaluation.get(id);
  }
}

import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { requestIdOf } from '../../common/http/request-id';
import { DEMO_WORKSPACE_ID } from '../workspaces/fixtures/demo-records';
import { AgentResponseDto, ProcessRequestDto } from './dto/agent.dto';
import { Orchestrator } from './orchestrator';

@ApiTags('agent')
@Controller('agent')
export class AgentController {
  constructor(private readonly orchestrator: Orchestrator) {}

  @Post('process')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Handle a customer message against the demo records' })
  @ApiOkResponse({ type: AgentResponseDto })
  process(@Body() body: ProcessRequestDto, @Req() request: Request): Promise<AgentResponseDto> {
    return this.orchestrator.process({
      message: body.message,
      customerId: body.customerId,
      workspaceId: DEMO_WORKSPACE_ID,
      requestId: requestIdOf(request),
    });
  }

  @Post('process/stream')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'The same, as server-sent events',
    description: 'Sends a "step" event for each step and one "result" event at the end.',
  })
  @ApiProduces('text/event-stream')
  async stream(
    @Body() body: ProcessRequestDto,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const disconnected = new AbortController();
    response.on('close', () => {
      disconnected.abort();
    });
    response.writeHead(HttpStatus.OK, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
    });
    const send = (event: string, data: object): void => {
      response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    const execution = this.orchestrator.run(
      {
        message: body.message,
        customerId: body.customerId,
        workspaceId: DEMO_WORKSPACE_ID,
        requestId: requestIdOf(request),
      },
      disconnected.signal,
    );
    for (;;) {
      const next = await execution.next();
      send(next.done ? 'result' : 'step', next.value);
      if (next.done) break;
    }
    response.end();
  }
}

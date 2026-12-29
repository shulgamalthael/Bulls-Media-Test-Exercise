import { Controller, Get, HttpStatus, Req, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { requestIdOf } from '../../common/http/request-id';
import { HealthResponseDto, LivenessResponseDto } from './dto/health-response.dto';
import { HealthService } from './health.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** For platform probes: polling the database would stop a serverless one from sleeping. */
  @Get('live')
  @ApiOperation({ summary: 'Whether the API process is running; checks no dependencies' })
  @ApiOkResponse({ type: LivenessResponseDto })
  live(): LivenessResponseDto {
    return { status: 'ok' };
  }

  @Get()
  @ApiOperation({ summary: 'Status of the API, database and ML service' })
  @ApiOkResponse({ type: HealthResponseDto, description: 'Fully working or degraded' })
  @ApiServiceUnavailableResponse({ type: HealthResponseDto, description: 'Database unavailable' })
  async check(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<HealthResponseDto> {
    const result = await this.health.check(requestIdOf(request));
    if (result.status === 'down') {
      response.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return result;
  }
}

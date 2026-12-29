import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { requestIdOf } from '../../common/http/request-id';
import {
  ApprovalResultDto,
  DecideApprovalDto,
  ResetSandboxDto,
  RunSandboxDto,
  SandboxDto,
  SandboxRunDto,
} from './dto/sandbox.dto';
import { SandboxService } from './sandbox.service';

@ApiTags('sandbox')
@ApiNotFoundResponse({ description: 'The sandbox has expired' })
@Controller('sandbox')
export class SandboxController {
  constructor(private readonly sandbox: SandboxService) {}

  @Post('reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Start over with a fresh private copy of the demo records' })
  @ApiOkResponse({ type: SandboxDto })
  reset(@Body() body: ResetSandboxDto): Promise<SandboxDto> {
    return this.sandbox.reset(body);
  }

  @Post('run')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change records of the sandbox and run the agent on them' })
  @ApiOkResponse({ type: SandboxRunDto })
  run(@Body() body: RunSandboxDto, @Req() request: Request): Promise<SandboxRunDto> {
    return this.sandbox.run(body, requestIdOf(request));
  }

  @Post('approvals/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve or reject an action the agent proposed' })
  @ApiOkResponse({ type: ApprovalResultDto })
  decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DecideApprovalDto,
    @Req() request: Request,
  ): Promise<ApprovalResultDto> {
    return this.sandbox.decide(id, body, requestIdOf(request));
  }
}

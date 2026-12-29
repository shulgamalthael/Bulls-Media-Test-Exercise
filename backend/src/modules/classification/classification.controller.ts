import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { requestIdOf } from '../../common/http/request-id';
import { ClassificationService } from './classification.service';
import { ModelInfoDto, PredictRequestDto, PredictResponseDto } from './dto/classification.dto';

@ApiTags('ml')
@ApiServiceUnavailableResponse({ description: 'The ML service is unavailable or has no model' })
@Controller('ml')
export class ClassificationController {
  constructor(private readonly classification: ClassificationService) {}

  @Get('model')
  @ApiOperation({ summary: 'Training configuration and computed metrics of the active model' })
  @ApiOkResponse({ type: ModelInfoDto })
  model(@Req() request: Request): Promise<ModelInfoDto> {
    return this.classification.getModel(requestIdOf(request));
  }

  @Post('predict')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Classify the intent of a customer message' })
  @ApiOkResponse({ type: PredictResponseDto })
  predict(@Body() body: PredictRequestDto, @Req() request: Request): Promise<PredictResponseDto> {
    return this.classification.predict(body.text, requestIdOf(request));
  }
}

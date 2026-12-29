import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { MlClient } from '../../common/ml/ml-client';
import { ModelInfoDto, PredictResponseDto } from './dto/classification.dto';

@Injectable()
export class ClassificationService {
  private readonly logger = new Logger(ClassificationService.name);

  constructor(private readonly mlClient: MlClient) {}

  predict(text: string, requestId: string): Promise<PredictResponseDto> {
    return this.orUnavailable(this.mlClient.predict(text, requestId));
  }

  getModel(requestId: string): Promise<ModelInfoDto> {
    return this.orUnavailable(this.mlClient.getModel(requestId));
  }

  private async orUnavailable<T>(result: Promise<T>): Promise<T> {
    try {
      return await result;
    } catch (error) {
      this.logger.warn({ err: error }, 'ML request failed');
      throw new ServiceUnavailableException('The ML model is currently unavailable');
    }
  }
}

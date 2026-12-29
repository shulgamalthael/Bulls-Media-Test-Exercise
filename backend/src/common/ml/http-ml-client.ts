import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Env } from '../config/env';
import { REQUEST_ID_HEADER } from '../http/request-id';
import { IntentPrediction, MlClient, MlHealth, MlModelInfo } from './ml-client';
import { parseMlHealth, parseModelInfo, parsePrediction } from './parse-ml-response';

@Injectable()
export class HttpMlClient extends MlClient {
  private readonly baseUrl: string | undefined;
  private readonly timeoutMs: number;

  constructor(config: ConfigService<Env, true>) {
    super();
    this.baseUrl = config.get('ML_SERVICE_URL', { infer: true });
    this.timeoutMs = config.get('ML_TIMEOUT_MS', { infer: true });
  }

  isConfigured(): boolean {
    return this.baseUrl !== undefined;
  }

  async getHealth(requestId: string): Promise<MlHealth> {
    return parseMlHealth(await this.request('/health', requestId));
  }

  async getModel(requestId: string): Promise<MlModelInfo> {
    return parseModelInfo(await this.request('/model', requestId));
  }

  async predict(text: string, requestId: string): Promise<IntentPrediction> {
    return parsePrediction(await this.request('/predict', requestId, { text }));
  }

  private async request(path: string, requestId: string, body?: object): Promise<unknown> {
    if (this.baseUrl === undefined) {
      throw new Error('ML service is not configured');
    }
    const response = await fetch(new URL(path, this.baseUrl), {
      method: body ? 'POST' : 'GET',
      headers: { [REQUEST_ID_HEADER]: requestId, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : null,
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`ML service responded with HTTP ${response.status}`);
    }
    return response.json();
  }
}

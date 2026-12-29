import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { Env } from './common/config/env';
import { MlClient } from './common/ml/ml-client';
import { configureApp } from './configure-app';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  configureApp(app);
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  await app.listen(config.get('PORT', { infer: true }));

  // On free hosting the ML service sleeps too. Waking it now shortens the first visitor's wait.
  const ml = app.get(MlClient);
  if (ml.isConfigured()) ml.getHealth('startup').catch(() => undefined);
}

void bootstrap();

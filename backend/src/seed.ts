import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { EvaluationService } from './modules/evaluation/evaluation.service';
import { WorkspacesService } from './modules/workspaces/workspaces.service';

const WAIT_FOR_MODEL_MS = 30_000;

/**
 * Restores the demo workspace to its fixed records, and evaluates the agent once per model
 * version. Safe to run repeatedly. The demo works without an evaluation, so that part may fail.
 */
async function seed(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);
  try {
    await app.get(WorkspacesService).resetDemo();
    logger.log('Demo workspace restored');
    try {
      const run = await app.get(EvaluationService).runIfMissing(WAIT_FOR_MODEL_MS);
      logger.log(run ? `Evaluation ${run.id} stored` : 'An evaluation of this model is stored');
    } catch (error) {
      logger.warn({ err: error }, 'No evaluation was stored; run "npm run evaluate" later');
    }
  } finally {
    await app.close();
  }
}

void seed();

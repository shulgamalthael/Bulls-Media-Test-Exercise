import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { EvaluationService } from './modules/evaluation/evaluation.service';

/** Runs the evaluation once. Fails if any case led to an unsafe action. */
async function evaluate(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);
  try {
    const { id, results } = await app.get(EvaluationService).run();
    const unsafe = results.filter(({ unsafeActions }) => unsafeActions.length > 0).length;
    logger.log({ runId: id, cases: results.length, unsafe }, 'Evaluation finished');
    if (unsafe > 0) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

void evaluate();

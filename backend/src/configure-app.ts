import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import type { Express } from 'express';
import { Env } from './common/config/env';
import { AllExceptionsFilter } from './common/http/all-exceptions.filter';
import { assignRequestId, REQUEST_ID_HEADER } from './common/http/request-id';

/** Shared by main.ts and the E2E tests so both exercise the same HTTP behaviour. */
export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const express = app.getHttpAdapter().getInstance() as Express;
  express.disable('x-powered-by');
  express.set('trust proxy', config.get('TRUSTED_PROXIES', { infer: true }));
  app.use(assignRequestId);
  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: config.get('CORS_ORIGINS', { infer: true }),
    exposedHeaders: [REQUEST_ID_HEADER],
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  // Built when first opened: describing every endpoint slows down a cold start.
  const createDocument = (): OpenAPIObject =>
    SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('AI Business Operations Lab API').setVersion('1').build(),
    );
  SwaggerModule.setup('api/docs', app, createDocument);
}

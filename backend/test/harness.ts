import { createServer, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeAll } from 'vitest';

/** Needs a real PostgreSQL at DATABASE_URL. The ML service is a local stub HTTP server. */
export const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('E2E tests need DATABASE_URL');

type AbstractType = abstract new (...args: never[]) => unknown;

let app: INestApplication | undefined;
let stub: Server | undefined;

export async function startApp(
  env: Record<string, string>,
  overrides: { token: Type | AbstractType; value: unknown }[] = [],
): Promise<INestApplication> {
  Object.assign(process.env, { LOG_LEVEL: 'silent', ML_TIMEOUT_MS: '1000' }, env);
  const { AppModule } = await import('../src/app.module');
  const { configureApp } = await import('../src/configure-app');
  const { ConfigService } = await import('@nestjs/config');
  const { validateEnv } = await import('../src/common/config/env');
  const values = validateEnv({ ...process.env });
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue({ get: (key: keyof typeof values) => values[key] });
  for (const { token, value } of overrides) {
    builder = builder.overrideProvider(token).useValue(value);
  }
  const moduleRef = await builder.compile();
  app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

export async function startMlStub(
  respond: (
    headers: NodeJS.Dict<string | string[]>,
    path: string | undefined,
    body: unknown,
  ) => unknown,
): Promise<string> {
  stub = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => {
      const body = respond(req.headers, req.url, raw === '' ? undefined : JSON.parse(raw));
      if (body === undefined) return; // hang, to trigger the client timeout
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(body));
    });
  });
  await new Promise<void>((resolve) => stub?.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(stub.address() as AddressInfo).port}`;
}

export const get = (target: INestApplication, path: string): request.Test =>
  request(target.getHttpServer() as Server).get(path);

/** Loading the application takes seconds on a busy machine and must not count as test time. */
beforeAll(async () => {
  await import('../src/app.module');
});

afterEach(async () => {
  await app?.close();
  stub?.closeAllConnections();
  stub?.close();
  app = undefined;
  stub = undefined;
});

export const post = (target: INestApplication, path: string, body: object): request.Test =>
  request(target.getHttpServer() as Server)
    .post(path)
    .send(body);

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { Env, validateEnv } from './common/config/env';
import { DatabaseModule } from './common/database/database.module';
import { RateLimitModule } from './common/http/rate-limit.module';
import { ClassificationModule } from './modules/classification/classification.module';
import { CustomersModule } from './modules/customers/customers.module';
import { AgentModule } from './modules/agent/agent.module';
import { AuditModule } from './modules/audit/audit.module';
import { KnowledgeModule } from './modules/knowledge/knowledge.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { WorkspacesModule } from './modules/workspaces/workspaces.module';
import { EvaluationModule } from './modules/evaluation/evaluation.module';
import { SandboxModule } from './modules/sandbox/sandbox.module';
import { ScenariosModule } from './modules/scenarios/scenarios.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnv }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL', { infer: true }),
          // Allow-list: headers and bodies may hold credentials or customer data.
          serializers: {
            req: (req: { id: unknown; method: string; url: string }) => ({
              id: req.id,
              method: req.method,
              path: req.url.split('?')[0],
            }),
            res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
          },
        },
      }),
    }),
    RateLimitModule,
    DatabaseModule,
    HealthModule,
    ClassificationModule,
    WorkspacesModule,
    CustomersModule,
    SubscriptionsModule,
    KnowledgeModule,
    AuditModule,
    AgentModule,
    ScenariosModule,
    SandboxModule,
    EvaluationModule,
  ],
})
export class AppModule {}

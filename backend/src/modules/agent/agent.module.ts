import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Env } from '../../common/config/env';
import { MlModule } from '../../common/ml/ml.module';
import { AuditModule } from '../audit/audit.module';
import { CustomersModule } from '../customers/customers.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { OrdersModule } from '../orders/orders.module';
import { PaymentsModule } from '../payments/payments.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { AgentController } from './agent.controller';
import { ApprovalStore } from './approval-store';
import { ApprovalsService } from './approvals.service';
import { Orchestrator } from './orchestrator';
import { Planner } from './planner';
import { AiProvider } from './providers/ai-provider';
import { MockAiProvider } from './providers/mock-ai-provider';
import { OpenAiProvider } from './providers/openai-provider';
import { RefundCreateTool, SubscriptionRestoreTool } from './tools/action-tools';
import {
  CustomerLookupTool,
  KnowledgeSearchTool,
  OrderLookupTool,
  PaymentLookupTool,
  SubscriptionLookupTool,
} from './tools/lookup-tools';
import { ToolExecutor } from './tools/tool-executor';
import { ToolRegistry } from './tools/tool-registry';

@Module({
  imports: [
    MlModule,
    AuditModule,
    CustomersModule,
    KnowledgeModule,
    OrdersModule,
    PaymentsModule,
    SubscriptionsModule,
    WorkspacesModule,
  ],
  controllers: [AgentController],
  providers: [
    Orchestrator,
    Planner,
    ToolRegistry,
    ToolExecutor,
    ApprovalStore,
    ApprovalsService,
    CustomerLookupTool,
    SubscriptionLookupTool,
    PaymentLookupTool,
    OrderLookupTool,
    KnowledgeSearchTool,
    RefundCreateTool,
    SubscriptionRestoreTool,
    MockAiProvider,
    OpenAiProvider,
    {
      provide: AiProvider,
      inject: [ConfigService, OpenAiProvider, MockAiProvider],
      useFactory: (
        config: ConfigService<Env, true>,
        openAi: OpenAiProvider,
        mock: MockAiProvider,
      ): AiProvider => {
        if (config.get('AI_PROVIDER', { infer: true }) === 'mock') return mock;
        if (openAi.isConfigured()) return openAi;
        new Logger(AiProvider.name).warn(
          'AI_PROVIDER is openai but OPENAI_API_KEY or OPENAI_MODEL is missing; using the mock',
        );
        return mock;
      },
    },
  ],
  exports: [Orchestrator, ApprovalsService],
})
export class AgentModule {}

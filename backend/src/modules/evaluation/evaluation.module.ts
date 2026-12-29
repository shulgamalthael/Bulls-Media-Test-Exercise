import { Module } from '@nestjs/common';
import { MlModule } from '../../common/ml/ml.module';
import { AgentModule } from '../agent/agent.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { EvaluationController } from './evaluation.controller';
import { EvaluationService } from './evaluation.service';

@Module({
  imports: [AgentModule, MlModule, WorkspacesModule],
  controllers: [EvaluationController],
  providers: [EvaluationService],
})
export class EvaluationModule {}

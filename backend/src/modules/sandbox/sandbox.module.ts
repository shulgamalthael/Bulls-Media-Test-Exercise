import { Module } from '@nestjs/common';
import { AgentModule } from '../agent/agent.module';
import { RecordsModule } from '../records/records.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { SandboxEditor } from './sandbox-editor';
import { SandboxController } from './sandbox.controller';
import { SandboxService } from './sandbox.service';

@Module({
  imports: [AgentModule, RecordsModule, WorkspacesModule],
  controllers: [SandboxController],
  providers: [SandboxService, SandboxEditor],
})
export class SandboxModule {}

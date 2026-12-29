import { Module } from '@nestjs/common';
import { AgentModule } from '../agent/agent.module';
import { RecordsModule } from '../records/records.module';
import { ScenariosController } from './scenarios.controller';
import { ScenariosService } from './scenarios.service';

@Module({
  imports: [AgentModule, RecordsModule],
  controllers: [ScenariosController],
  providers: [ScenariosService],
})
export class ScenariosModule {}

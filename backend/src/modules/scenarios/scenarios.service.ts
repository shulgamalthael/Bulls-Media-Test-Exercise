import { Injectable, NotFoundException } from '@nestjs/common';
import type { AgentResponseDto } from '../agent/dto/agent.dto';
import { Orchestrator } from '../agent/orchestrator';
import { RecordsService } from '../records/records.service';
import { DEMO_WORKSPACE_ID } from '../workspaces/fixtures/demo-records';
import type { ScenarioDetailDto, ScenarioSummaryDto } from './dto/scenario.dto';
import { SCENARIOS } from './fixtures';
import type { Scenario } from './types';

@Injectable()
export class ScenariosService {
  constructor(
    private readonly records: RecordsService,
    private readonly orchestrator: Orchestrator,
  ) {}

  list(): ScenarioSummaryDto[] {
    return SCENARIOS.map(toSummary);
  }

  async get(id: string): Promise<ScenarioDetailDto> {
    const scenario = findScenario(id);
    const scope = { workspaceId: DEMO_WORKSPACE_ID, customerId: scenario.customerId };
    return { ...toSummary(scenario), records: await this.records.get(scope) };
  }

  /** Runs the agent on the shared demo records, which it cannot change. */
  run(id: string, requestId: string): Promise<AgentResponseDto> {
    const { message, customerId } = toSummary(findScenario(id));
    return this.orchestrator.process({
      message,
      customerId,
      workspaceId: DEMO_WORKSPACE_ID,
      requestId,
    });
  }
}

function findScenario(id: string): Scenario {
  const scenario = SCENARIOS.find((item) => item.id === id);
  if (!scenario) throw new NotFoundException('No scenario with this ID');
  return scenario;
}

function toSummary({
  cases,
  ...scenario
}: Scenario): Pick<ScenarioSummaryDto, keyof ScenarioSummaryDto> {
  const { id, title, kind, situation, expectedBehaviour, customerId } = scenario;
  const message = cases[0]?.message ?? '';
  return { id, title, kind, situation, expectedBehaviour, customerId, message };
}

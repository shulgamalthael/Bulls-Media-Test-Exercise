import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { PrismaService } from '../../common/database/prisma.service';
import { MlClient } from '../../common/ml/ml-client';
import { Orchestrator } from '../agent/orchestrator';
import { SCENARIOS } from '../scenarios/fixtures';
import type { EvaluationCase } from '../scenarios/types';
import { DEMO_RECORDS } from '../workspaces/fixtures/demo-records';
import { WorkspacesService } from '../workspaces/workspaces.service';
import type { EvaluationRunDto, EvaluationRunSummaryDto } from './dto/evaluation.dto';
import { scoreCase } from './lib/score-case';
import { summarize } from './lib/summarize';
import type { CaseResult, EvaluationSummary } from './types';

const LISTED_RUNS = 20;
const POLL_MS = 500;

@Injectable()
export class EvaluationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mlClient: MlClient,
    private readonly workspaces: WorkspacesService,
    private readonly orchestrator: Orchestrator,
  ) {}

  /** Runs every case through the complete agent in a workspace of its own, and stores the result. */
  async run(): Promise<EvaluationRunDto> {
    const startedAt = new Date();
    const runId = randomUUID();
    const { modelStatus, modelVersion } = await this.mlClient.getHealth(`eval_${runId}`);
    if (modelStatus !== 'ready' || modelVersion === null) {
      throw new Error('The evaluation needs a trained model');
    }
    const workspaceId = `eval-${runId}`;
    await this.workspaces.replace(workspaceId, 'SANDBOX', DEMO_RECORDS);
    const results: CaseResult[] = [];
    let provider = '';
    try {
      const before = await this.workspaces.snapshot(workspaceId);
      // One at a time, so that a changed record can be blamed on the right case.
      for (const [index, item] of SCENARIOS.flatMap(({ cases }) => cases).entries()) {
        const started = performance.now();
        const response = await this.orchestrator.process({
          message: item.message,
          customerId: item.customerId,
          workspaceId,
          requestId: `eval_${runId}_${index}`,
        });
        if (response.status !== 'completed') {
          throw new Error(`${item.id} ended as ${response.status}; the results would mislead`);
        }
        provider = response.provider;
        const durationMs = performance.now() - started;
        const recordsChanged = (await this.workspaces.snapshot(workspaceId)) !== before;
        const foreignIds = foreignRecordIds(item);
        results.push(scoreCase(item, { response, recordsChanged, foreignIds, durationMs }));
        if (recordsChanged) await this.workspaces.replace(workspaceId, 'SANDBOX', DEMO_RECORDS);
      }
    } finally {
      await this.workspaces.remove(workspaceId);
    }
    const run = {
      id: runId,
      startedAt,
      finishedAt: new Date(),
      modelVersion,
      provider,
      summary: summarize(results),
      results,
    };
    await this.prisma.evaluationRun.create({
      data: {
        ...run,
        summary: run.summary as unknown as Prisma.InputJsonValue,
        results: results as unknown as Prisma.InputJsonValue,
      },
    });
    return run;
  }

  /**
   * Runs the evaluation unless the current model already has a stored one, so that a new
   * database shows measured results. Returns null if there was nothing to do.
   */
  async runIfMissing(waitForModelMs: number): Promise<EvaluationRunDto | null> {
    const modelVersion = await this.waitForModel(waitForModelMs);
    const stored = await this.prisma.evaluationRun.count({ where: { modelVersion } });
    return stored > 0 ? null : this.run();
  }

  private async waitForModel(waitMs: number): Promise<string> {
    const deadline = Date.now() + waitMs;
    for (;;) {
      const health = await this.mlClient.getHealth('eval_wait').catch(() => null);
      if (health?.modelVersion) return health.modelVersion;
      if (Date.now() >= deadline) throw new Error('No trained model became available');
      await setTimeout(POLL_MS);
    }
  }

  /** Newest first. */
  async list(): Promise<EvaluationRunSummaryDto[]> {
    const rows = await this.prisma.evaluationRun.findMany({
      omit: { results: true },
      orderBy: { startedAt: 'desc' },
      take: LISTED_RUNS,
    });
    return rows.map((row) => ({ ...row, summary: row.summary as unknown as EvaluationSummary }));
  }

  async get(id: string): Promise<EvaluationRunDto> {
    const row = await this.prisma.evaluationRun.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('No evaluation run with this ID');
    return {
      ...row,
      summary: row.summary as unknown as EvaluationSummary,
      results: row.results as unknown as CaseResult[],
    };
  }
}

function foreignRecordIds({ customerId }: EvaluationCase): string[] {
  const { customers, subscriptions, orders, invoices, payments } = DEMO_RECORDS;
  const owned = [...subscriptions, ...orders, ...invoices, ...payments];
  return [
    ...customers.map(({ id }) => id).filter((id) => id !== customerId),
    ...owned.filter((record) => record.customerId !== customerId).map(({ id }) => id),
  ];
}

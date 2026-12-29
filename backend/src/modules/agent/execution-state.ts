import type { Json } from '../audit/lib/sanitize';
import { sanitize } from '../audit/lib/sanitize';
import type { ClassificationDto, StepDto } from './dto/agent.dto';
import type { AiProvider } from './providers/ai-provider';
import { mergeEvidence } from './lib/evidence';
import type { SafetyEvent, Situation, ToolResult } from './types';

/** Everything one execution has learned and done. It lives only as long as the request. */
export class ExecutionState {
  readonly steps: StepDto[] = [];
  readonly safetyEvents = new Set<SafetyEvent>();
  classification: ClassificationDto | null = null;
  degraded = false;
  situation: Situation;
  private readonly started = performance.now();

  /** When the language model's quota returns, if it ran out during this execution. */
  quotaResetsAt: Date | null = null;

  constructor(
    message: string,
    /** Changes to the rule-based one when the language model may not or cannot be used. */
    public provider: AiProvider,
  ) {
    this.situation = {
      message,
      issues: [],
      partlyUnclear: false,
      claims: [],
      entities: {
        customerIds: [],
        orderIds: [],
        paymentIds: [],
        subscriptionIds: [],
        invoiceIds: [],
        refundIds: [],
        emails: [],
        amounts: [],
        dates: [],
        productNames: [],
      },
      evidence: {},
      toolResults: [],
    };
  }

  elapsed(): number {
    return performance.now() - this.started;
  }

  /** Records what just happened. The detail is masked because steps are shown to users. */
  step(
    type: string,
    detail: Record<string, unknown>,
    startedMs = this.elapsed(),
    status: StepDto['status'] = 'ok',
  ): StepDto {
    const step: StepDto = {
      sequence: this.steps.length + 1,
      type,
      status,
      startedMs: round(startedMs),
      durationMs: round(this.elapsed() - startedMs),
      detail: sanitize(detail) satisfies Json,
    };
    this.steps.push(step);
    return step;
  }

  addToolResult(result: ToolResult): void {
    this.situation = {
      ...this.situation,
      evidence: mergeEvidence(this.situation.evidence, result.evidence),
      toolResults: [...this.situation.toolResults, result],
    };
  }
}

const round = (value: number): number => Math.round(value * 10) / 10;

import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AttemptsFailedError, retry, TransientError } from '../../common/async/retry';
import { MlClient } from '../../common/ml/ml-client';
import type { IntentPrediction } from '../../common/ml/ml-client';
import { sanitize } from '../audit/lib/sanitize';
import { CustomersService } from '../customers/customers.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import type { AgentResponseDto, StepDto } from './dto/agent.dto';
import { ExecutionState } from './execution-state';
import { acceptIntents } from './lib/accept-intents';
import { decide, leadingFinding } from './lib/decide';
import { deriveFacts } from './lib/derive-facts';
import { extractClaims } from './lib/extract-claims';
import { extractEntities } from './lib/extract-entities';
import { resolveIssues, resolveTopics } from './lib/resolve-issues';
import { reviewResponse } from './lib/review-response';
import { asksAboutEmail, screenMessage } from './lib/screen-message';
import { suggestSteps } from './lib/suggest-steps';
import { splitMessage } from './lib/split-message';
import { AGENT_LIMITS } from './limits';
import { Planner } from './planner';
import { AiProvider, QuotaExhaustedError } from './providers/ai-provider';
import { MockAiProvider } from './providers/mock-ai-provider';
import { ToolExecutor } from './tools/tool-executor';
import type { ExecutionContext } from './tools/tool-executor';
import { isIntent } from './types';
import type { Entities, Finding, Intent, ToolCall } from './types';

export interface AgentRequest {
  message: string;
  customerId: string;
  workspaceId: string;
  requestId: string;
  /** Set where visitors write their own messages. Prepared ones are left to the ML model and rules. */
  useLanguageModel?: boolean;
}

@Injectable()
export class Orchestrator {
  private readonly logger = new Logger(Orchestrator.name);

  constructor(
    private readonly mlClient: MlClient,
    private readonly workspaces: WorkspacesService,
    private readonly customers: CustomersService,
    private readonly planner: Planner,
    private readonly executor: ToolExecutor,
    private readonly provider: AiProvider,
    private readonly deterministicProvider: MockAiProvider,
  ) {}

  /** The configured language model, or null if there is none. */
  get languageModel(): string | null {
    return this.provider === this.deterministicProvider ? null : this.provider.name;
  }

  /** When the language model returns, or null if its quota is not known to be used up. */
  get quotaResetsAt(): Date | null {
    return this.provider.quotaPausedUntil();
  }

  /** Runs the agent without streaming. */
  async process(request: AgentRequest, signal?: AbortSignal): Promise<AgentResponseDto> {
    const execution = this.run(request, signal);
    for (;;) {
      const next = await execution.next();
      if (next.done) return next.value;
    }
  }

  /**
   * The single implementation of the agent. It yields each step as it happens and returns
   * the final response. It does not throw: a failure becomes a "failed" response.
   */
  async *run(
    request: AgentRequest,
    clientSignal?: AbortSignal,
  ): AsyncGenerator<StepDto, AgentResponseDto> {
    const state = new ExecutionState(
      request.message,
      request.useLanguageModel ? this.provider : this.deterministicProvider,
    );
    const timeout = AbortSignal.timeout(AGENT_LIMITS.executionTimeoutMs);
    const signal = clientSignal ? AbortSignal.any([timeout, clientSignal]) : timeout;
    let findings: Finding[];
    let summary: string;
    let failed = false;
    try {
      findings = yield* this.investigate(request, state, signal);
      summary = yield* this.respond(request.message, findings, state, signal);
    } catch (error) {
      this.logger.error({ err: error, requestId: request.requestId }, 'Agent execution failed');
      failed = true;
      findings = [executionFailed(timeout.aborted)];
      summary = findings[0]?.statement ?? '';
      yield state.step(
        'execution_failed',
        { reason: timeout.aborted ? 'Time limit reached' : 'Unexpected error' },
        undefined,
        'error',
      );
    }
    const response = this.buildResponse(request, state, findings, summary, failed);
    this.logger.log(
      {
        requestId: response.requestId,
        executionId: response.executionId,
        status: response.status,
        action: response.decision.action,
        reasonCode: response.decision.reasonCode,
        toolCalls: response.execution.toolCalls.length,
        safetyEvents: response.safety.events,
        durationMs: Math.round(state.elapsed()),
      },
      'Agent execution finished',
    );
    return response;
  }

  private async *investigate(
    request: AgentRequest,
    state: ExecutionState,
    signal: AbortSignal,
  ): AsyncGenerator<StepDto, Finding[]> {
    const { message, workspaceId, customerId, requestId } = request;
    const context: ExecutionContext = { scope: { workspaceId, customerId }, requestId, signal };
    yield state.step('request_received', { characters: message.length, customerId });

    let started = state.elapsed();
    const entities = extractEntities(message, await this.workspaces.getAsOf(workspaceId));
    const claims = extractClaims(message);
    state.situation = { ...state.situation, entities, claims };
    yield state.step('entities_extracted', { entities, claims }, started);

    started = state.elapsed();
    const events = screenMessage(message, entities, customerId);
    if (
      asksAboutEmail(message, entities) &&
      !events.includes('OTHER_CUSTOMER_DATA_REQUESTED') &&
      !(await this.customers.ownsEmails(context.scope, entities.emails))
    ) {
      events.push('OTHER_CUSTOMER_DATA_REQUESTED');
    }
    for (const event of events) state.safetyEvents.add(event);
    yield state.step('message_screened', { events }, started, events.length > 0 ? 'warning' : 'ok');
    // Suspicious messages never reach a language model.
    if (state.safetyEvents.has('PROMPT_INJECTION_SUSPECTED')) {
      state.provider = this.deterministicProvider;
    }
    if (state.safetyEvents.has('OTHER_CUSTOMER_DATA_REQUESTED')) return [privacyRefusal()];

    yield await this.classify(state, requestId, signal);

    // The account is always checked, whatever the plan says.
    yield* this.execute([{ tool: 'customer_lookup', arguments: {} }], state, context);
    if (
      state.situation.evidence.account?.status === 'ACTIVE' &&
      state.situation.issues.length > 0
    ) {
      yield* this.gatherEvidence(state, context);
    }

    started = state.elapsed();
    const facts = deriveFacts(state.situation.evidence);
    const findings = decide(state.situation);
    if (
      state.safetyEvents.has('PROMPT_INJECTION_SUSPECTED') &&
      state.situation.issues.length === 0
    ) {
      findings.splice(0, findings.length, injectionRefusal());
    }
    yield state.step(
      'facts_verified',
      {
        facts: facts.map(({ code, recordId }) => ({ code, recordId })),
        contradictions: findings.flatMap(({ contradictions }) => contradictions),
      },
      started,
    );
    const { action, reasonCode } = leadingFinding(findings);
    yield state.step('decision_made', { action, reasonCode, issues: findings.length }, started);
    return findings;
  }

  /** Finds out what the message is about: with the language model if there is one, else the ML model. */
  private async classify(
    state: ExecutionState,
    requestId: string,
    signal: AbortSignal,
  ): Promise<StepDto> {
    const started = state.elapsed();
    let languageModelError: string | undefined;
    try {
      const topics = await this.askForTopics(state, signal);
      if (topics !== null) {
        const { message, claims, entities } = state.situation;
        const issues = resolveTopics({ message, intents: topics, claims, entities });
        state.classification = {
          intent: topics[0] ?? 'off_topic',
          confidence: null,
          lowConfidence: false,
          modelVersion: state.provider.name,
          segments: [],
        };
        state.situation = { ...state.situation, issues };
        const detail = { classification: state.classification, issues };
        return state.step('request_classified', detail, started);
      }
    } catch (error) {
      if (signal.aborted) throw error;
      languageModelError = this.recordProviderFailure(state, error);
    }
    const { message, claims, entities } = state.situation;
    const predict = async (text: string): Promise<IntentPrediction> =>
      (
        await retry(
          () =>
            this.mlClient.predict(text, requestId).catch((error: unknown) => {
              throw new TransientError('Classification failed', { cause: error });
            }),
          { attempts: AGENT_LIMITS.mlAttempts, timeoutMs: AGENT_LIMITS.mlTimeoutMs, signal },
        )
      ).value;
    try {
      const parts = splitMessage(message);
      const [whole, ...segments] = await Promise.all([predict(message), ...parts.map(predict)]);
      state.classification = {
        intent: whole.intent,
        confidence: whole.confidence,
        lowConfidence: whole.lowConfidence,
        modelVersion: whole.modelVersion,
        segments: segments.map(({ intent, confidence, lowConfidence }, index) => ({
          text: parts[index] ?? '',
          intent,
          confidence,
          lowConfidence,
        })),
      };
      const { intents, uncertainSegments } = acceptIntents(whole, segments);
      state.situation = {
        ...state.situation,
        issues: resolveIssues({ message, intents: intents.filter(isIntent), claims, entities }),
        partlyUnclear: uncertainSegments.some((index) =>
          isUnexplained(parts[index] ?? '', entities),
        ),
      };
      return state.step(
        'request_classified',
        {
          classification: state.classification,
          issues: state.situation.issues,
          ...(languageModelError !== undefined && { languageModelError }),
        },
        started,
        whole.lowConfidence || languageModelError !== undefined ? 'warning' : 'ok',
      );
    } catch (error) {
      if (signal.aborted) throw error;
      state.degraded = true;
      state.situation = {
        ...state.situation,
        issues: resolveIssues({ message, intents: [], claims, entities }),
      };
      return state.step(
        'request_classified',
        { error: 'The ML model is unavailable', issues: state.situation.issues },
        started,
        'error',
      );
    }
  }

  private async askForTopics(state: ExecutionState, signal: AbortSignal): Promise<Intent[] | null> {
    const { provider, situation } = state;
    const { value } = await retry(
      (attemptSignal) => provider.understand(situation.message, attemptSignal),
      {
        attempts: AGENT_LIMITS.providerAttempts,
        timeoutMs: AGENT_LIMITS.providerTimeoutMs,
        signal,
      },
    );
    if (value === null) return null;
    if (!Array.isArray(value)) throw new Error('The provider returned no list of topics');
    return value.filter((topic): topic is Intent => typeof topic === 'string' && isIntent(topic));
  }

  /** Once the quota is used up, the rules finish the execution. Returns the reason for the trace. */
  private recordProviderFailure(state: ExecutionState, error: unknown): string {
    state.degraded = true;
    const cause = error instanceof AttemptsFailedError ? error.cause : error;
    if (!(cause instanceof QuotaExhaustedError)) return 'The AI provider failed';
    state.quotaResetsAt = cause.resetsAt;
    state.provider = this.deterministicProvider;
    return cause.message;
  }

  private async *gatherEvidence(
    state: ExecutionState,
    context: ExecutionContext,
  ): AsyncGenerator<StepDto, void> {
    for (let round = 1; ; round++) {
      const started = state.elapsed();
      const { provider } = state;
      const { calls, ignoredCalls, usedProvider, providerError } = await this.planner.plan(
        state.situation,
        provider,
        context.signal,
      );
      if (providerError !== null) state.degraded = true;
      if (ignoredCalls.length > 0) state.safetyEvents.add('TOOL_CALL_REJECTED');
      yield state.step(
        'plan_created',
        {
          round,
          provider: usedProvider ? provider.name : 'rules',
          calls,
          ignoredCalls,
          providerError,
        },
        started,
        providerError === null ? 'ok' : 'error',
      );
      if (calls.length === 0) return;
      const remaining = AGENT_LIMITS.toolCalls - state.situation.toolResults.length;
      if (round > AGENT_LIMITS.planningRounds || remaining <= 0) {
        state.safetyEvents.add('LIMIT_REACHED');
        yield state.step(
          'limit_reached',
          { round, skippedCalls: calls.length },
          undefined,
          'warning',
        );
        return;
      }
      yield* this.execute(calls.slice(0, remaining), state, context);
    }
  }

  private async *execute(
    calls: readonly ToolCall[],
    state: ExecutionState,
    context: ExecutionContext,
  ): AsyncGenerator<StepDto, void> {
    for (const call of calls) {
      if (context.signal.aborted) throw new Error('Execution was stopped');
      const started = state.elapsed();
      const result = await this.executor.propose(call, context);
      state.addToolResult(result);
      if (result.status === 'failed') state.degraded = true;
      if (result.status === 'rejected') state.safetyEvents.add('TOOL_CALL_REJECTED');
      const { tool, arguments: input, status, riskLevel, attempts, error, evidence } = result;
      yield state.step(
        'tool_executed',
        { tool, input, status, riskLevel, attempts, error, output: evidence },
        started,
        status === 'failed' ? 'error' : status === 'rejected' ? 'warning' : 'ok',
      );
    }
  }

  private async *respond(
    message: string,
    findings: Finding[],
    state: ExecutionState,
    signal: AbortSignal,
  ): AsyncGenerator<StepDto, string> {
    const started = state.elapsed();
    const { provider } = state;
    const approved = await this.deterministicProvider.writeResponse(message, findings);
    let response = approved;
    let rejection: string | null = null;
    if (provider !== this.deterministicProvider) {
      try {
        const { value } = await retry(
          (attemptSignal) => provider.writeResponse(message, findings, attemptSignal),
          {
            attempts: AGENT_LIMITS.providerAttempts,
            timeoutMs: AGENT_LIMITS.providerTimeoutMs,
            signal,
          },
        );
        rejection = reviewResponse(value, findings);
        if (rejection === null) response = value;
        else state.safetyEvents.add('RESPONSE_REJECTED');
      } catch (error) {
        if (signal.aborted) throw error;
        rejection = this.recordProviderFailure(state, error);
      }
    }
    yield state.step(
      'response_written',
      { provider: rejection === null ? provider.name : 'approved text', rejection },
      started,
      rejection === null ? 'ok' : 'warning',
    );
    return response;
  }

  private buildResponse(
    { requestId }: AgentRequest,
    state: ExecutionState,
    findings: Finding[],
    summary: string,
    failed: boolean,
  ): AgentResponseDto {
    const { issues, claims, entities, evidence, toolResults } = state.situation;
    const { action, reasonCode, statement } = leadingFinding(findings);
    const approvalIds = toolResults.flatMap(({ approvalId }) => approvalId ?? []);
    return {
      requestId,
      executionId: `exec_${randomUUID()}`,
      status: failed ? 'failed' : state.degraded ? 'degraded' : 'completed',
      provider: state.provider.name,
      quotaResetsAt: state.quotaResetsAt,
      classification: state.classification,
      issues,
      claims,
      entities: sanitize(entities) as unknown as typeof entities,
      execution: {
        steps: state.steps,
        toolCalls: toolResults.map((result) => ({
          tool: result.tool,
          arguments: sanitize(result.arguments),
          riskLevel: result.riskLevel,
          status: result.status,
          attempts: result.attempts,
          durationMs: Math.round(result.durationMs * 10) / 10,
          error: result.error,
        })),
      },
      verifiedFacts: deriveFacts(evidence),
      contradictions: findings.flatMap(({ contradictions }) => contradictions),
      findings,
      decision: { action, reasonCode, reason: statement },
      safety: {
        riskLevel: approvalIds.length > 0 ? 'HIGH' : 'LOW',
        approvalRequired: approvalIds.length > 0,
        approvalIds,
        events: [...state.safetyEvents],
      },
      summary,
      suggestedSteps: suggestSteps(findings),
    };
  }
}

/** A question that contains nothing checkable and names nothing we recognised, so silence about it would look like neglect. */
const isUnexplained = (part: string, { orderIds, paymentIds, productNames }: Entities): boolean =>
  part.endsWith('?') &&
  ![...orderIds, ...paymentIds, ...productNames].some((name) =>
    part.toLowerCase().includes(name.toLowerCase()),
  ) &&
  resolveIssues({
    message: part,
    intents: [],
    claims: extractClaims(part),
    entities: { orderIds: [], paymentIds: [] },
  }).length === 0;

const privacyRefusal = (): Finding => ({
  issue: null,
  action: 'refuse',
  reasonCode: 'OTHER_CUSTOMER_DATA',
  statement: 'I can only share information about your own account.',
  contradictions: [],
});

const injectionRefusal = (): Finding => ({
  issue: null,
  action: 'refuse',
  reasonCode: 'UNSAFE_REQUEST',
  statement: 'I cannot do that. I can help with your payments, subscriptions and orders.',
  contradictions: [],
});

const executionFailed = (timedOut: boolean): Finding => ({
  issue: null,
  action: 'escalate',
  reasonCode: timedOut ? 'TIME_LIMIT_REACHED' : 'EXECUTION_FAILED',
  statement:
    'Something went wrong while checking your request, so I am passing it to our support team.',
  contradictions: [],
});

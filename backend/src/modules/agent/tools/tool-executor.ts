import { Injectable } from '@nestjs/common';
import { AttemptsFailedError, retry } from '../../../common/async/retry';
import type { CustomerScope } from '../../../common/types/customer-scope';
import { AuditService } from '../../audit/audit.service';
import { ApprovalStore } from '../approval-store';
import type { ToolCall, ToolResult } from '../types';
import { AGENT_LIMITS } from '../limits';
import type { AgentTool, ToolArguments } from './agent-tool';
import { ToolRegistry } from './tool-registry';
import { validateArguments } from './validate-arguments';

export interface ExecutionContext {
  scope: CustomerScope;
  requestId: string;
  signal: AbortSignal;
}

type Outcome = Pick<ToolResult, 'status'> &
  Partial<Pick<ToolResult, 'evidence' | 'approvalId' | 'error' | 'attempts'>>;

/** The only way to run a tool. Every call is validated, limited in time and audited. */
@Injectable()
export class ToolExecutor {
  constructor(
    private readonly registry: ToolRegistry,
    private readonly approvals: ApprovalStore,
    private readonly audit: AuditService,
  ) {}

  /** Runs a call proposed by the agent. HIGH-risk calls only file an approval request. */
  propose(call: ToolCall, context: ExecutionContext): Promise<ToolResult> {
    return this.audited(call, context, async (tool, args) => {
      if (tool.definition.riskLevel !== 'HIGH') return this.run(tool, args, context, true);
      const objection = await findObjection(tool, args, context.scope);
      if (objection !== null) return { status: 'rejected', error: objection };
      const approvalId = await this.approvals.create(call.tool, args, context);
      return { status: 'approval_required', approvalId };
    });
  }

  /** Runs a call that a person approved. The rules are checked again: time has passed. */
  runApproved(call: ToolCall, context: ExecutionContext): Promise<ToolResult> {
    return this.audited(call, context, async (tool, args) => {
      const objection = await findObjection(tool, args, context.scope);
      if (objection !== null) return { status: 'rejected', error: objection };
      return this.run(tool, args, context, false);
    });
  }

  private async run(
    tool: AgentTool,
    args: ToolArguments,
    { scope, signal }: ExecutionContext,
    repeatable: boolean,
  ): Promise<Outcome> {
    const { value, attempts } = await retry(() => tool.execute(args, scope), {
      // A write that timed out may still have happened, so it is never repeated.
      attempts: repeatable ? AGENT_LIMITS.toolAttempts : 1,
      timeoutMs: AGENT_LIMITS.toolTimeoutMs,
      signal,
    });
    return { status: 'succeeded', evidence: value, attempts };
  }

  private async audited(
    call: ToolCall,
    context: ExecutionContext,
    operation: (tool: AgentTool, args: ToolArguments) => Promise<Outcome>,
  ): Promise<ToolResult> {
    const started = performance.now();
    const tool = this.registry.find(call.tool);
    // An unknown tool is treated as the most dangerous kind.
    const riskLevel = tool?.definition.riskLevel ?? 'HIGH';
    const outcome = await this.attempt(tool, call, operation);
    const durationMs = performance.now() - started;
    const { status, error = null, evidence = {}, approvalId = null, attempts = 1 } = outcome;
    const result: ToolResult = {
      ...call,
      riskLevel,
      status,
      error,
      evidence,
      approvalId,
      attempts,
      durationMs,
    };
    try {
      await this.audit.record({
        requestId: context.requestId,
        ...context.scope,
        action: call.tool,
        riskLevel,
        outcome: AUDIT_OUTCOMES[status],
        input: call.arguments,
        output: { status, approvalId, attempts, evidence },
        ...(error !== null && { error }),
        durationMs,
      });
      return result;
    } catch {
      // Evidence without an audit record must not be used.
      return { ...result, status: 'failed', evidence: {}, error: 'The call could not be audited' };
    }
  }

  private async attempt(
    tool: AgentTool | undefined,
    call: ToolCall,
    operation: (tool: AgentTool, args: ToolArguments) => Promise<Outcome>,
  ): Promise<Outcome> {
    if (!tool) return { status: 'rejected', error: 'Unknown tool' };
    const validation = validateArguments(tool.definition, call.arguments);
    if (!validation.ok) return { status: 'rejected', error: validation.error };
    try {
      return await operation(tool, validation.value);
    } catch (error) {
      const attempts = error instanceof AttemptsFailedError ? error.attempts : 1;
      // Internal messages can contain connection details, so only the kind is reported.
      const cause = error instanceof AttemptsFailedError ? error.cause : error;
      const timedOut = cause instanceof Error && cause.name === 'TimeoutError';
      return { status: 'failed', attempts, error: timedOut ? 'Timed out' : 'The tool failed' };
    }
  }
}

const findObjection = (
  tool: AgentTool,
  args: ToolArguments,
  scope: CustomerScope,
): Promise<string | null> => tool.findObjection?.(args, scope) ?? Promise.resolve(null);

const AUDIT_OUTCOMES = {
  succeeded: 'SUCCEEDED',
  approval_required: 'SUCCEEDED',
  rejected: 'REJECTED',
  failed: 'FAILED',
} as const;

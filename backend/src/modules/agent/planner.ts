import { Injectable } from '@nestjs/common';
import { AttemptsFailedError, retry } from '../../common/async/retry';
import { callKey, nextCalls } from './lib/next-calls';
import { AGENT_LIMITS } from './limits';
import type { AiProvider } from './providers/ai-provider';
import { ToolRegistry } from './tools/tool-registry';
import type { Situation, ToolCall } from './types';

export interface Plan {
  calls: ToolCall[];
  /** Actions the provider proposed although the business rules do not call for them. */
  ignoredCalls: ToolCall[];
  /** False if the provider left planning to the rules or its plan was unusable. */
  usedProvider: boolean;
  /** Why the provider's own plan was not used, or null. */
  providerError: string | null;
}

@Injectable()
export class Planner {
  constructor(private readonly registry: ToolRegistry) {}

  /**
   * Asks the provider for the next calls, drops repeats, and adds any required lookup the
   * provider left out. A failing provider therefore cannot lead to a decision without evidence.
   */
  async plan(situation: Situation, provider: AiProvider, signal: AbortSignal): Promise<Plan> {
    const done = new Set(situation.toolResults.map(callKey));
    let proposed: ToolCall[] | null = null;
    let providerError: string | null = null;
    try {
      const { value } = await retry(
        (attemptSignal) => provider.plan(situation, this.registry.definitions(), attemptSignal),
        {
          attempts: AGENT_LIMITS.providerAttempts,
          timeoutMs: AGENT_LIMITS.providerTimeoutMs,
          signal,
        },
      );
      proposed = value === null ? null : parseCalls(value);
    } catch (error) {
      if (signal.aborted) throw error;
      providerError = error instanceof AttemptsFailedError ? error.message : 'Invalid plan';
    }
    const required = new Map(nextCalls(situation).map((call) => [callKey(call), call]));
    const optional = new Map<string, ToolCall>();
    const ignoredCalls: ToolCall[] = [];
    for (const call of proposed ?? []) {
      const key = callKey(call);
      if (done.has(key) || required.has(key)) continue;
      // Looking something up is harmless; an action needs a reason in the rules.
      if (this.registry.find(call.tool)?.definition.riskLevel === 'HIGH') ignoredCalls.push(call);
      else optional.set(key, call);
    }
    // Required calls come first, so that no limit can squeeze them out.
    return {
      calls: [...required.values(), ...optional.values()],
      ignoredCalls,
      usedProvider: proposed !== null,
      providerError,
    };
  }
}

/** Checks only the shape. The executor validates tool names and arguments. */
export function parseCalls(value: unknown): ToolCall[] {
  if (!Array.isArray(value)) throw new Error('A plan must be a list of tool calls');
  return value.map((item: unknown) => {
    const call = item as Partial<Record<keyof ToolCall, unknown>> | null;
    const args = call?.arguments;
    if (
      typeof call?.tool !== 'string' ||
      typeof args !== 'object' ||
      args === null ||
      Array.isArray(args)
    ) {
      throw new Error('A tool call needs a name and arguments');
    }
    return { tool: call.tool, arguments: args as Record<string, unknown> };
  });
}

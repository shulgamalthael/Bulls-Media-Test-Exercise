import type { Finding, Situation } from '../types';
import type { ToolDefinition } from '../tools/agent-tool';

/** The provider's request or token limit is reached. Retrying would not help before `resetsAt`. */
export class QuotaExhaustedError extends Error {
  constructor(readonly resetsAt: Date) {
    super('The quota of the AI provider is used up');
    this.name = 'QuotaExhaustedError';
  }
}

/**
 * Boundary to a language model. It may say what a message is about, which tools to run and how
 * to word a reply. Its output is untrusted: topics and calls are validated, wording is reviewed.
 */
export abstract class AiProvider {
  abstract readonly name: string;

  /** Never throws. */
  abstract isConfigured(): boolean;

  /** Never throws. Null unless the quota is known to be used up. */
  abstract quotaPausedUntil(): Date | null;

  /** The intents of a message as untrusted data, or null to leave it to the ML model. */
  abstract understand(message: string, signal: AbortSignal): Promise<unknown>;

  /**
   * The next tool calls as untrusted data. An empty list means enough is known, null that
   * planning is left to the rules.
   */
  abstract plan(
    situation: Situation,
    tools: readonly ToolDefinition[],
    signal: AbortSignal,
  ): Promise<unknown>;

  abstract writeResponse(
    message: string,
    findings: readonly Finding[],
    signal: AbortSignal,
  ): Promise<string>;
}

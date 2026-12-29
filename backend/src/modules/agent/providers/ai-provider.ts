import type { Finding, Situation } from '../types';
import type { ToolDefinition } from '../tools/agent-tool';

/**
 * Boundary to a language model. It may suggest which tools to run and how to word a
 * reply. Its output is untrusted: calls are validated and wording is reviewed.
 */
export abstract class AiProvider {
  abstract readonly name: string;

  /** Never throws. */
  abstract isConfigured(): boolean;

  /** The next tool calls as untrusted data; an empty list means enough is known. */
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

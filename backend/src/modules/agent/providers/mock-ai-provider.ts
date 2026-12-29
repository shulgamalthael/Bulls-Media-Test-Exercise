import { Injectable } from '@nestjs/common';
import { nextCalls } from '../lib/next-calls';
import type { Finding, Situation, ToolCall } from '../types';
import { AiProvider } from './ai-provider';

/** Rule-based and deterministic. It is not a language model and needs no key or network. */
@Injectable()
export class MockAiProvider extends AiProvider {
  readonly name = 'mock';

  isConfigured(): boolean {
    return true;
  }

  quotaPausedUntil(): null {
    return null;
  }

  understand(): Promise<null> {
    return Promise.resolve(null);
  }

  plan(situation: Situation): Promise<ToolCall[]> {
    return Promise.resolve(nextCalls(situation));
  }

  writeResponse(_message: string, findings: readonly Finding[]): Promise<string> {
    return Promise.resolve([...new Set(findings.map(({ statement }) => statement))].join('\n\n'));
  }
}

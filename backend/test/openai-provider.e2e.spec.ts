import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import type { Env } from '../src/common/config/env';
import { OpenAiProvider } from '../src/modules/agent/providers/openai-provider';
import type { ToolDefinition } from '../src/modules/agent/tools/agent-tool';
import { ExecutionState } from '../src/modules/agent/execution-state';
import { startMlStub } from './harness';

/** Runs against a local stand-in for the API. The real OpenAI service is never called. */
const providerAt = (url: string, key: string | undefined = 'test-key'): OpenAiProvider => {
  const values = { OPENAI_API_KEY: key, OPENAI_MODEL: 'test-model', OPENAI_BASE_URL: url };
  return new OpenAiProvider({
    get: (name: keyof typeof values) => values[name],
  } as unknown as ConfigService<Env, true>);
};
const { signal } = new AbortController();
const tools: ToolDefinition[] = [
  {
    name: 'order_lookup',
    description: 'Orders',
    riskLevel: 'LOW',
    parameters: { orderId: { description: 'ID', pattern: /^ord_/, required: false } },
  },
];

describe('OpenAiProvider', () => {
  it('sends tools and masked data, and returns the requested calls', async () => {
    let sent: unknown;
    let authorization: unknown;
    const url = await startMlStub((headers, _path, body) => {
      sent = body;
      authorization = headers.authorization;
      const call = { function: { name: 'order_lookup', arguments: '{"orderId":"ord_1"}' } };
      const broken = { function: { name: 'order_lookup', arguments: '{oops' } };
      return { choices: [{ message: { tool_calls: [call, broken] } }] };
    });
    const { situation } = new ExecutionState('I am anna.berg@example.com, where is my order?');
    expect(await providerAt(url).plan(situation, tools, signal)).toEqual([
      { tool: 'order_lookup', arguments: { orderId: 'ord_1' } },
      { tool: 'order_lookup', arguments: null },
    ]);
    expect(authorization).toBe('Bearer test-key');
    expect(JSON.stringify(sent)).toContain('a***@example.com');
    expect(JSON.stringify(sent)).not.toContain('anna.berg');
    expect(sent).toMatchObject({
      model: 'test-model',
      tools: [{ type: 'function', function: { name: 'order_lookup' } }],
    });
  });

  it('returns no calls when the model asks for none, and its text otherwise', async () => {
    const url = await startMlStub(() => ({ choices: [{ message: { content: ' DONE ' } }] }));
    const provider = providerAt(url);
    expect(await provider.plan(new ExecutionState('hi').situation, tools, signal)).toEqual([]);
    expect(await provider.writeResponse('hi', [], signal)).toBe('DONE');
  });

  it('reports an unusable response and an unreachable service', async () => {
    const url = await startMlStub(() => ({ unexpected: true }));
    await expect(providerAt(url).writeResponse('hi', [], signal)).rejects.toThrow('unexpected');
    await expect(
      providerAt('http://127.0.0.1:1').writeResponse('hi', [], signal),
    ).rejects.toMatchObject({ name: 'TransientError' });
  });

  it('is not configured without a key', () => {
    const values: Record<string, unknown> = { OPENAI_MODEL: 'm', OPENAI_BASE_URL: 'http://x' };
    const config = { get: (name: string) => values[name] } as unknown as ConfigService<Env, true>;
    expect(new OpenAiProvider(config).isConfigured()).toBe(false);
  });
});

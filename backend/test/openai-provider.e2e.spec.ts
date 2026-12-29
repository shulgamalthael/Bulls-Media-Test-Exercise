import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/common/config/env';
import { QuotaExhaustedError } from '../src/modules/agent/providers/ai-provider';
import { MockAiProvider } from '../src/modules/agent/providers/mock-ai-provider';
import { OpenAiProvider } from '../src/modules/agent/providers/openai-provider';
import type { ToolDefinition } from '../src/modules/agent/tools/agent-tool';
import { ExecutionState } from '../src/modules/agent/execution-state';
import { startMlStub } from './harness';

/** Runs against a local stand-in for the API. The real OpenAI service is never called. */
const providerAt = (url: string, plansLookups = true): OpenAiProvider => {
  const values = {
    OPENAI_API_KEY: 'test-key',
    OPENAI_MODEL: 'test-model',
    OPENAI_BASE_URL: url,
    OPENAI_REASONING_EFFORT: 'none',
    OPENAI_PLANS_LOOKUPS: plansLookups,
  };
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

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('OpenAiProvider', () => {
  it('asks for topics in a fixed format and masks the whole message', async () => {
    let sent: unknown;
    const url = await startMlStub((_headers, _path, body) => {
      sent = body;
      return { choices: [{ message: { content: '{"topics":["order_status"]}' } }] };
    });
    const message = `${'Long story. '.repeat(100)}Where is my order? anna.berg@example.com`;
    expect(await providerAt(url).understand(message, signal)).toEqual(['order_status']);
    expect(sent).toMatchObject({
      response_format: { json_schema: { strict: true } },
      reasoning_effort: 'none',
    });
    expect(JSON.stringify(sent)).toContain('Where is my order? a***@example.com');
    expect(JSON.stringify(sent)).not.toContain('anna.berg');
  });

  it('saves requests by leaving planning to the rules unless told otherwise', async () => {
    const request = vi.spyOn(globalThis, 'fetch');
    const { situation } = new ExecutionState('hi', new MockAiProvider());
    expect(await providerAt('http://127.0.0.1:1', false).plan(situation, tools, signal)).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    [429, '120', 120],
    [429, null, 60],
    [402, 'soon', 60],
  ])('pauses after HTTP %i with retry-after %s', async (status, retryAfter, seconds) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = Date.now();
    const headers = retryAfter === null ? undefined : { 'retry-after': retryAfter };
    const request = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(new Response('{}', { status, headers })));
    const provider = providerAt('http://127.0.0.1:1');
    const resetsAt = new Date(start + seconds * 1000);
    const ask = (): Promise<unknown> => provider.understand('hi', signal);
    await expect(ask()).rejects.toEqual(new QuotaExhaustedError(resetsAt));
    await expect(ask()).rejects.toMatchObject({ resetsAt });
    expect(request).toHaveBeenCalledTimes(1);
    expect(provider.quotaPausedUntil()).toEqual(resetsAt);

    vi.setSystemTime(resetsAt);
    expect(provider.quotaPausedUntil()).toBeNull();
    await expect(ask()).rejects.toBeInstanceOf(QuotaExhaustedError);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('does not mistake a busy service for a used-up quota', async () => {
    const busy = new Response('{}', { status: 429, headers: { 'retry-after': '5' } });
    const answer = new Response('{"choices":[{"message":{"content":"Hello"}}]}');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(busy).mockResolvedValueOnce(answer);
    const provider = providerAt('http://127.0.0.1:1');
    await expect(provider.understand('hi', signal)).rejects.toThrow('busy');
    expect(await provider.writeResponse('hi', [], signal)).toBe('Hello');
  });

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
    const { situation } = new ExecutionState(
      'I am anna.berg@example.com, where is my order?',
      new MockAiProvider(),
    );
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
    expect(
      await provider.plan(new ExecutionState('hi', new MockAiProvider()).situation, tools, signal),
    ).toEqual([]);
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

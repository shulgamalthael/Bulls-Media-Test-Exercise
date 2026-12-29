import type {
  AgentResponse,
  EvaluationRun,
  EvaluationRunSummary,
  ModelInfo,
  Prediction,
  Records,
  Sandbox,
  SandboxChanges,
  Scenario,
  ScenarioSummary,
  Step,
} from './types';
import { checkServices } from './wake';

/** Services on free hosting can take this long to wake up. Vercel allows no more than two minutes. */
const TIMEOUT_MS = 120_000;
/** After this long, find out whether a service is asleep and tell the visitor. */
const SLOW_MS = 3_000;

/** An error whose message can be shown to the visitor. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
  }
}

async function request(path: string, body?: object, signal?: AbortSignal): Promise<Response> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const slow = setTimeout(() => void checkServices(), SLOW_MS);
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body && JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      cache: 'no-store',
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError('The API did not respond. It may still be starting, so try again shortly.');
  } finally {
    clearTimeout(slow);
  }
  if (response.status >= 500) void checkServices();
  if (!response.ok) throw new ApiError(await describeFailure(response), response.status);
  return response;
}

async function describeFailure(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { messages?: string[] } | null;
  if (response.status < 500 && body?.messages?.length) return body.messages.join('. ');
  return `The API could not answer (HTTP ${response.status}). It may still be starting, so try again shortly.`;
}

const json = async <T>(path: string, body?: object, signal?: AbortSignal): Promise<T> =>
  (await request(path, body, signal)).json() as Promise<T>;

export const listScenarios = (signal?: AbortSignal) =>
  json<ScenarioSummary[]>('/scenarios', undefined, signal);

export const getScenario = (id: string, signal?: AbortSignal) =>
  json<Scenario>(`/scenarios/${id}`, undefined, signal);

export const getModel = (signal?: AbortSignal) => json<ModelInfo>('/ml/model', undefined, signal);

export const predict = (text: string) => json<Prediction>('/ml/predict', { text });

export const listRuns = (signal?: AbortSignal) =>
  json<EvaluationRunSummary[]>('/evaluation/runs', undefined, signal);

export const getRun = (id: string, signal?: AbortSignal) =>
  json<EvaluationRun>(`/evaluation/runs/${id}`, undefined, signal);

export const resetSandbox = (customerId: string, sandboxId?: string) =>
  json<Sandbox>('/sandbox/reset', { customerId, sandboxId });

export const runSandbox = (input: {
  sandboxId: string;
  customerId: string;
  message: string;
  changes: SandboxChanges;
}) => json<{ response: AgentResponse; records: Records }>('/sandbox/run', input);

export const decideApproval = (
  sandboxId: string,
  approvalId: string,
  decision: 'approve' | 'reject',
) =>
  json<{ status: string; reason: string | null; records: Records }>(
    `/sandbox/approvals/${approvalId}`,
    { sandboxId, decision },
  );

/** Runs the agent on the demo records and reports every step as it arrives. */
export async function streamAgent(
  input: { message: string; customerId: string },
  onStep: (step: Step) => void,
  signal: AbortSignal,
): Promise<AgentResponse> {
  const response = await request('/agent/process/stream', input, signal);
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';
    for (const event of events) {
      const [, type, data] = /^event: (\w+)\ndata: (.*)$/s.exec(event) ?? [];
      if (type === 'step') onStep(JSON.parse(data ?? '') as Step);
      if (type === 'result') return JSON.parse(data ?? '') as AgentResponse;
    }
  }
  throw new ApiError('The connection ended before the agent finished. Please run it again.');
}

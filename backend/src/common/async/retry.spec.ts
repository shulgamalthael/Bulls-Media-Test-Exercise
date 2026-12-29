import { describe, expect, it, vi } from 'vitest';
import { retry, TransientError } from './retry';

const signal = new AbortController().signal;
const options = { attempts: 3, timeoutMs: 20, signal, delayMs: 1 };
const hang = (): Promise<never> => new Promise(() => undefined);

describe('retry', () => {
  it('recovers from transient errors and counts attempts', async () => {
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new TransientError('busy'))
      .mockResolvedValue('ok');
    expect(await retry(operation, options)).toEqual({ value: 'ok', attempts: 2 });
  });

  it('stops after the attempt limit when every attempt times out', async () => {
    const operation = vi.fn(hang);
    await expect(retry(operation, options)).rejects.toMatchObject({ attempts: 3 });
    expect(operation).toHaveBeenCalledTimes(3);
  });

  it('does not retry permanent errors', async () => {
    const operation = vi.fn(() => Promise.reject(new Error('bad input')));
    await expect(retry(operation, options)).rejects.toMatchObject({ attempts: 1 });
  });

  it('stops at once when the execution is aborted', async () => {
    const controller = new AbortController();
    const operation = vi.fn(hang);
    const result = retry(operation, { ...options, timeoutMs: 5000, signal: controller.signal });
    controller.abort();
    await expect(result).rejects.toMatchObject({ attempts: 1 });
    expect(operation).toHaveBeenCalledTimes(1);
  });
});

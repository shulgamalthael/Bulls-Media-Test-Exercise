'use client';

import { useSyncExternalStore } from 'react';
import type { AgentResponse } from './types';

export interface RecordedRun {
  recordedAt: string;
  source: 'Guided Demo' | 'Sandbox';
  message: string;
  customerId: string;
  response: AgentResponse;
}

/** The number changes with the shape of the stored responses. */
const KEY = 'lab.runs.2';
const MAX_RUNS = 10;
const NONE: RecordedRun[] = [];

let cache: { raw: string | null; runs: RecordedRun[] } = { raw: null, runs: NONE };
const listeners = new Set<() => void>();

function read(): RecordedRun[] {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(KEY);
  } catch {
    return cache.runs; // Storage can be blocked. The runs then last until the page is reloaded.
  }
  if (raw !== null && raw !== cache.raw) {
    try {
      cache = { raw, runs: JSON.parse(raw) as RecordedRun[] };
    } catch {
      cache = { raw, runs: NONE };
    }
  }
  return cache.runs;
}

/** Keeps the latest runs in this browser tab. Nothing is sent anywhere. */
export function recordRun(run: Omit<RecordedRun, 'recordedAt'>): void {
  const runs = [{ ...run, recordedAt: new Date().toISOString() }, ...read()].slice(0, MAX_RUNS);
  const raw = JSON.stringify(runs);
  cache = { raw, runs };
  try {
    sessionStorage.setItem(KEY, raw);
  } catch {
    // Kept in memory only.
  }
  listeners.forEach((notify) => notify());
}

export function useRecordedRuns(): RecordedRun[] {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    read,
    () => NONE,
  );
}

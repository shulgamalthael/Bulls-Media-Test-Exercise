import type { Json } from './lib/sanitize';

export interface AuditEntry {
  requestId: string;
  workspaceId: string;
  customerId: string | null;
  action: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  /** REJECTED means a rule stopped the action; FAILED means it broke. */
  outcome: 'SUCCEEDED' | 'REJECTED' | 'FAILED';
  input: unknown;
  output?: unknown;
  error?: string;
  durationMs: number;
}

export interface AuditRecordView extends Omit<AuditEntry, 'input' | 'output' | 'error'> {
  id: string;
  createdAt: Date;
  input: Json;
  output: Json;
  error: string | null;
}

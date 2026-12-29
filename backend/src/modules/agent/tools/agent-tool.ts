import type { OnModuleInit } from '@nestjs/common';
import type { CustomerScope } from '../../../common/types/customer-scope';
import type { Evidence, RiskLevel } from '../types';
import type { ToolRegistry } from './tool-registry';

export interface ToolParameter {
  description: string;
  pattern: RegExp;
  required: boolean;
}

export interface ToolDefinition {
  name: string;
  description: string;
  /** HIGH tools run only after a person approves them. */
  riskLevel: RiskLevel;
  /** Every argument is a string. Both validation and the model's schema come from this. */
  parameters: Readonly<Record<string, ToolParameter>>;
}

export type ToolArguments = Readonly<Record<string, string>>;

/**
 * A thin wrapper around a domain service. The scope comes from the signed-in customer and
 * is never an argument, so no caller can point a tool at someone else's records.
 */
export abstract class AgentTool implements OnModuleInit {
  abstract readonly definition: ToolDefinition;

  constructor(private readonly registry: ToolRegistry) {}

  onModuleInit(): void {
    this.registry.register(this);
  }

  abstract execute(args: ToolArguments, scope: CustomerScope): Promise<Evidence>;

  /** Why the business rules forbid this call, or null. Every HIGH-risk tool must have it. */
  findObjection?(args: ToolArguments, scope: CustomerScope): Promise<string | null>;
}

export const ID_PATTERNS = {
  order: /^ord_[a-z0-9]{1,20}$/,
  payment: /^(?:pay|txn)_[a-z0-9]{1,20}$/,
  subscription: /^sub_[a-z0-9]{1,20}$/,
} as const;

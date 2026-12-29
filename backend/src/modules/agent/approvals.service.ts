import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DEMO_WORKSPACE_ID } from '../workspaces/fixtures/demo-records';
import { ApprovalStore } from './approval-store';
import { ToolExecutor } from './tools/tool-executor';
import type { ToolArguments } from './tools/agent-tool';

export interface ApprovalOutcome {
  customerId: string;
  status: string;
  /** Why nothing was done, or null. */
  reason: string | null;
}

/** The human side of HIGH-risk actions. The agent has no access to this service. */
@Injectable()
export class ApprovalsService {
  constructor(
    private readonly store: ApprovalStore,
    private readonly executor: ToolExecutor,
  ) {}

  async approve(workspaceId: string, id: string, requestId: string): Promise<ApprovalOutcome> {
    if (workspaceId === DEMO_WORKSPACE_ID) {
      throw new ConflictException('Shared demo records cannot be changed. Use a sandbox.');
    }
    const request = await this.store.close(workspaceId, id, 'APPROVED');
    if (!request) throw new NotFoundException('No pending approval request with this ID');
    const { customerId } = request;
    const { status, error } = await this.executor.runApproved(
      { tool: request.tool, arguments: request.arguments as ToolArguments },
      {
        scope: { workspaceId, customerId },
        requestId,
        signal: new AbortController().signal,
      },
    );
    return { customerId, status, reason: error };
  }

  async reject(workspaceId: string, id: string): Promise<ApprovalOutcome> {
    const request = await this.store.close(workspaceId, id, 'REJECTED');
    if (!request) throw new NotFoundException('No pending approval request with this ID');
    return {
      customerId: request.customerId,
      status: 'rejected',
      reason: 'The request was rejected by a person',
    };
  }
}

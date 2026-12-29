import { Injectable } from '@nestjs/common';
import type { ApprovalRequest } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import type { CustomerScope } from '../../common/types/customer-scope';
import type { ToolArguments } from './tools/agent-tool';

@Injectable()
export class ApprovalStore {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    tool: string,
    args: ToolArguments,
    { scope, requestId }: { scope: CustomerScope; requestId: string },
  ): Promise<string> {
    const { id } = await this.prisma.approvalRequest.create({
      data: { ...scope, requestId, tool, arguments: args },
    });
    return id;
  }

  /** Moves a pending request to its final state. Null if there is none, so it works only once. */
  async close(
    workspaceId: string,
    id: string,
    status: 'APPROVED' | 'REJECTED',
  ): Promise<ApprovalRequest | null> {
    const { count } = await this.prisma.approvalRequest.updateMany({
      where: { id, workspaceId, status: 'PENDING' },
      data: { status, decidedAt: new Date() },
    });
    return count === 1 ? this.prisma.approvalRequest.findUnique({ where: { id } }) : null;
  }
}

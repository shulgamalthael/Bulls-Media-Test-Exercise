import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { sanitize, sanitizeText } from './lib/sanitize';
import type { AuditEntry, AuditRecordView } from './types';

/** Records can be added and read, never changed or removed. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Rejects if the record cannot be stored, so callers cannot carry on unaudited. */
  async record(entry: AuditEntry): Promise<void> {
    await this.prisma.auditRecord.create({
      data: {
        requestId: entry.requestId,
        workspaceId: entry.workspaceId,
        customerId: entry.customerId,
        action: entry.action,
        riskLevel: entry.riskLevel,
        outcome: entry.outcome,
        input: sanitize(entry.input) ?? Prisma.JsonNull,
        output: sanitize(entry.output) ?? Prisma.DbNull,
        error: entry.error === undefined ? null : sanitizeText(entry.error),
        durationMs: Math.round(entry.durationMs),
      },
    });
  }

  /** Oldest first. */
  async listByRequest(requestId: string): Promise<AuditRecordView[]> {
    const rows = await this.prisma.auditRecord.findMany({
      where: { requestId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => ({
      ...row,
      input: sanitize(row.input),
      output: sanitize(row.output),
    }));
  }
}

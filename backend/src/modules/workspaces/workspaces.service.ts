import { Injectable } from '@nestjs/common';
import type { WorkspaceKind } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { DEMO_AS_OF, DEMO_RECORDS, DEMO_WORKSPACE_ID } from './fixtures/demo-records';
import type { BusinessRecords } from './fixtures/demo-records';

@Injectable()
export class WorkspacesService {
  constructor(private readonly prisma: PrismaService) {}

  /** The date that business rules treat as today in this workspace. */
  async getAsOf(workspaceId: string): Promise<Date> {
    const { asOf } = await this.prisma.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      select: { asOf: true },
    });
    return asOf;
  }

  async resetDemo(): Promise<void> {
    await this.replace(DEMO_WORKSPACE_ID, 'DEMO', DEMO_RECORDS);
  }

  async remove(...ids: string[]): Promise<void> {
    await this.prisma.workspace.deleteMany({ where: { id: { in: ids } } });
    await this.prisma.approvalRequest.deleteMany({ where: { workspaceId: { in: ids } } });
  }

  /** Whether this is a visitor's sandbox that has not expired. Never true for other workspaces. */
  async isOpenSandbox(id: string): Promise<boolean> {
    const where = { id, kind: 'SANDBOX' as const, expiresAt: { gt: new Date() } };
    return (await this.prisma.workspace.count({ where })) > 0;
  }

  /** Removes expired sandboxes, and the oldest ones beyond the number to keep. */
  async pruneSandboxes(keep: number): Promise<void> {
    const sandboxes = await this.prisma.workspace.findMany({
      where: { kind: 'SANDBOX', expiresAt: { not: null } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, expiresAt: true },
    });
    const now = new Date();
    const obsolete = sandboxes.filter(
      ({ expiresAt }, index) => index >= keep || (expiresAt !== null && expiresAt <= now),
    );
    if (obsolete.length > 0) await this.remove(...obsolete.map(({ id }) => id));
  }

  /** Every business record of a workspace in a fixed order, for detecting changes. */
  async snapshot(workspaceId: string): Promise<string> {
    const query = { where: { workspaceId }, orderBy: { id: 'asc' } } as const;
    return JSON.stringify(
      await Promise.all([
        this.prisma.customer.findMany(query),
        this.prisma.subscription.findMany(query),
        this.prisma.order.findMany(query),
        this.prisma.invoice.findMany(query),
        this.prisma.payment.findMany(query),
        this.prisma.refund.findMany(query),
      ]),
    );
  }

  /** Atomically replaces everything in one workspace. Other workspaces are not touched. */
  async replace(
    id: string,
    kind: WorkspaceKind,
    records: BusinessRecords,
    expiresAt: Date | null = null,
  ): Promise<void> {
    const scoped = <T extends object>(rows: T[]): (T & { workspaceId: string })[] =>
      rows.map((row) => ({ ...row, workspaceId: id }));
    await this.prisma.$transaction([
      // Two instances starting together would otherwise both try to create the workspace.
      this.prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`,
      this.prisma.workspace.deleteMany({ where: { id } }),
      this.prisma.workspace.create({ data: { id, kind, asOf: DEMO_AS_OF, expiresAt } }),
      this.prisma.customer.createMany({ data: scoped(records.customers) }),
      this.prisma.subscription.createMany({ data: scoped(records.subscriptions) }),
      this.prisma.order.createMany({ data: scoped(records.orders) }),
      this.prisma.invoice.createMany({ data: scoped(records.invoices) }),
      this.prisma.payment.createMany({ data: scoped(records.payments) }),
      this.prisma.refund.createMany({ data: scoped(records.refunds) }),
    ]);
  }
}

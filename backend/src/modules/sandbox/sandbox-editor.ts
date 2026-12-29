import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import type { CustomerScope } from '../../common/types/customer-scope';
import type { SandboxChangesDto } from './dto/sandbox.dto';

const SECOND_PAYMENT_DELAY_MS = 2 * 60 * 1000;

/** Applies a visitor's edits. Every write is limited to one customer of one sandbox. */
@Injectable()
export class SandboxEditor {
  constructor(private readonly prisma: PrismaService) {}

  async apply(scope: CustomerScope, changes: SandboxChangesDto, today: Date): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { workspaceId, customerId } = scope;
      if (changes.customer) {
        const { status, canManageBilling } = changes.customer;
        const where = { workspaceId, id: customerId };
        const data = withoutUndefined({ status, canManageBilling });
        await tx.customer.updateMany({ where, data });
      }
      for (const { id, status, autoRenew, usageCount } of changes.subscriptions ?? []) {
        const data = withoutUndefined({
          status,
          autoRenew,
          usageCount,
          restrictionReason:
            status && (status === 'RESTRICTED' ? ('PAYMENT_DECLINED' as const) : null),
        });
        assertFound(await tx.subscription.updateMany({ where: { ...scope, id }, data }), id);
      }
      for (const { id, status, deliveredAt } of changes.orders ?? []) {
        if (status === undefined && deliveredAt === undefined) continue;
        const date = deliveredAt === undefined ? today : new Date(deliveredAt);
        if (date > today) throw new BadRequestException(`${id} cannot be delivered in the future`);
        const delivered = status ? status === 'DELIVERED' : deliveredAt !== undefined;
        const data = withoutUndefined({
          status: status ?? (delivered ? ('DELIVERED' as const) : undefined),
          deliveredAt: delivered ? date : null,
        });
        assertFound(await tx.order.updateMany({ where: { ...scope, id }, data }), id);
      }
      for (const { id, billedMinor } of changes.invoices ?? []) {
        const where = { ...scope, id };
        assertFound(await tx.invoice.updateMany({ where, data: { billedMinor } }), id);
      }
      for (const { id, status, amountMinor, duplicate } of changes.payments ?? []) {
        const data = withoutUndefined({
          status,
          amountMinor,
          declineReason: status && (status === 'DECLINED' ? 'INSUFFICIENT_FUNDS' : null),
        });
        // Prisma reports zero rows for an update without values.
        if (Object.keys(data).length > 0) {
          assertFound(await tx.payment.updateMany({ where: { ...scope, id }, data }), id);
        }
        if (duplicate) await this.duplicatePayment(tx, scope, id);
      }
    });
  }

  /** Repeating the same edit does not add a third payment. */
  private async duplicatePayment(
    tx: Prisma.TransactionClient,
    scope: CustomerScope,
    id: string,
  ): Promise<void> {
    const payment = await tx.payment.findFirst({ where: { ...scope, id } });
    if (!payment) throw noSuchRecord(id);
    const copy = {
      ...payment,
      id: `${id}copy`,
      createdAt: new Date(payment.createdAt.getTime() + SECOND_PAYMENT_DELAY_MS),
    };
    await tx.payment.createMany({ data: [copy], skipDuplicates: true });
  }
}

function assertFound({ count }: { count: number }, id: string): void {
  if (count === 0) throw noSuchRecord(id);
}

const noSuchRecord = (id: string): BadRequestException =>
  new BadRequestException(`This customer has no record ${id}`);

type Defined<T> = { [K in keyof T]?: Exclude<T[K], undefined> };

function withoutUndefined<T extends object>(value: T): Defined<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined),
  ) as Defined<T>;
}

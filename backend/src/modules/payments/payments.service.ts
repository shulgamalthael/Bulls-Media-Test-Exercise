import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import type { CustomerScope } from '../../common/types/customer-scope';
import { findDuplicateCharges } from './lib/find-duplicate-charges';
import type { DuplicateCharge, InvoiceView, PaymentView } from './types';

const PAYMENT_INCLUDE = {
  invoice: { select: { subscriptionId: true, orderId: true } },
  refunds: { orderBy: { requestedAt: 'desc' } },
} satisfies Prisma.PaymentInclude;

type PaymentRow = Prisma.PaymentGetPayload<{ include: typeof PAYMENT_INCLUDE }>;

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Newest first. */
  async list({ workspaceId, customerId }: CustomerScope): Promise<PaymentView[]> {
    const rows = await this.prisma.payment.findMany({
      where: { workspaceId, customerId },
      include: PAYMENT_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map(toPaymentView);
  }

  async find({ workspaceId, customerId }: CustomerScope, id: string): Promise<PaymentView | null> {
    const row = await this.prisma.payment.findFirst({
      where: { workspaceId, customerId, id },
      include: PAYMENT_INCLUDE,
    });
    return row && toPaymentView(row);
  }

  async listForOrder(scope: CustomerScope, orderId: string): Promise<PaymentView[]> {
    return (await this.list(scope)).filter((payment) => payment.orderId === orderId);
  }

  async findDuplicateCharges(scope: CustomerScope): Promise<DuplicateCharge[]> {
    return findDuplicateCharges(await this.list(scope));
  }

  /** Newest first. */
  async listInvoices({ workspaceId, customerId }: CustomerScope): Promise<InvoiceView[]> {
    const rows = await this.prisma.invoice.findMany({
      where: { workspaceId, customerId },
      orderBy: [{ issuedAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      subscriptionId: row.subscriptionId,
      orderId: row.orderId,
      billed: { amountMinor: row.billedMinor, currency: row.currency },
      expected: { amountMinor: row.expectedMinor, currency: row.currency },
      discrepancyMinor: row.billedMinor - row.expectedMinor,
      issuedAt: row.issuedAt,
    }));
  }
}

function toPaymentView(row: PaymentRow): PaymentView {
  return {
    id: row.id,
    invoiceId: row.invoiceId,
    subscriptionId: row.invoice?.subscriptionId ?? null,
    orderId: row.invoice?.orderId ?? null,
    amountMinor: row.amountMinor,
    currency: row.currency,
    status: row.status,
    declineReason: row.declineReason,
    createdAt: row.createdAt,
    refunds: row.refunds.map((refund) => ({
      id: refund.id,
      paymentId: refund.paymentId,
      amountMinor: refund.amountMinor,
      currency: row.currency,
      status: refund.status,
      requestedAt: refund.requestedAt,
      completedAt: refund.completedAt,
    })),
  };
}

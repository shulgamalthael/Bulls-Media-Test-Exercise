import type { Money } from '../../common/types/money';

export interface RefundView extends Money {
  id: string;
  paymentId: string;
  status: 'PENDING' | 'COMPLETED' | 'REJECTED';
  requestedAt: Date;
  completedAt: Date | null;
}

export interface PaymentView extends Money {
  id: string;
  invoiceId: string | null;
  subscriptionId: string | null;
  orderId: string | null;
  status: 'SUCCEEDED' | 'DECLINED' | 'PENDING';
  declineReason: string | null;
  createdAt: Date;
  refunds: RefundView[];
}

export interface InvoiceView {
  id: string;
  subscriptionId: string | null;
  orderId: string | null;
  billed: Money;
  expected: Money;
  /** Billed minus expected, in minor units. Anything but zero is a billing error. */
  discrepancyMinor: number;
  issuedAt: Date;
}

export interface DuplicateCharge {
  invoiceId: string;
  /** Successful payments of the same invoice, oldest first. */
  paymentIds: string[];
}

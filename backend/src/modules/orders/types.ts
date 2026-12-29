import type { Money } from '../../common/types/money';

export interface OrderView {
  id: string;
  productName: string;
  status: 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
  total: Money;
  placedAt: Date;
  deliveredAt: Date | null;
}

export type RefundIneligibility =
  | 'NOT_DELIVERED'
  | 'ORDER_CANCELLED'
  | 'NOT_PAID'
  | 'REFUND_PENDING'
  | 'ALREADY_REFUNDED'
  | 'WINDOW_CLOSED';

export type RefundEligibility =
  | { eligible: true; paymentId: string; amount: Money; deadline: Date }
  | { eligible: false; reason: RefundIneligibility };

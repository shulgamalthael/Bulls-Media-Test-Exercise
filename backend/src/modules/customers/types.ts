export interface CustomerView {
  id: string;
  name: string;
  email: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
  canManageBilling: boolean;
  createdAt: Date;
}

export interface HistoryEvent {
  at: Date;
  type:
    | 'ORDER_PLACED'
    | 'ORDER_DELIVERED'
    | 'PAYMENT_SUCCEEDED'
    | 'PAYMENT_DECLINED'
    | 'PAYMENT_PENDING'
    | 'REFUND_REQUESTED'
    | 'REFUND_COMPLETED';
  recordId: string;
}

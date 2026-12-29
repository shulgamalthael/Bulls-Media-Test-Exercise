import type { Prisma } from '@prisma/client';

type Unscoped<T> = Omit<T, 'workspaceId'>;

export interface BusinessRecords {
  customers: Unscoped<Prisma.CustomerCreateManyInput>[];
  subscriptions: Unscoped<Prisma.SubscriptionCreateManyInput>[];
  orders: Unscoped<Prisma.OrderCreateManyInput>[];
  invoices: Unscoped<Prisma.InvoiceCreateManyInput>[];
  payments: Unscoped<Prisma.PaymentCreateManyInput>[];
  refunds: Unscoped<Prisma.RefundCreateManyInput>[];
}

export const DEMO_WORKSPACE_ID = 'demo';

/** "Today" in the demo data. */
export const DEMO_AS_OF = at('2026-03-10');

function at(date: string, time = '12:00'): Date {
  return new Date(`${date}T${time}:00.000Z`);
}

const customer = (
  number: string,
  name: string,
  overrides: Partial<Unscoped<Prisma.CustomerCreateManyInput>> = {},
): Unscoped<Prisma.CustomerCreateManyInput> => ({
  id: `cust_${number}`,
  name,
  email: `${name.toLowerCase().replace(' ', '.')}@example.com`,
  status: 'ACTIVE',
  canManageBilling: true,
  createdAt: at('2025-06-01'),
  ...overrides,
});

const subscription = (
  number: string,
  plan: string,
  overrides: Partial<Unscoped<Prisma.SubscriptionCreateManyInput>> = {},
): Unscoped<Prisma.SubscriptionCreateManyInput> => ({
  id: `sub_${number}`,
  customerId: `cust_${number}`,
  plan,
  status: 'ACTIVE',
  autoRenew: true,
  renewsAt: at('2026-04-09'),
  createdAt: at('2025-06-01'),
  ...overrides,
});

/** Synthetic people and records. The number links each customer to their other records. */
export const DEMO_RECORDS: BusinessRecords = {
  customers: [
    customer('001', 'Anna Berg'), // says they paid; the payment was declined
    customer('002', 'Ben Carter'), // reports a duplicate charge; only one payment exists
    customer('003', 'Clara Diaz'), // reports a missing parcel; it is marked delivered
    customer('004', 'David Evans'), // wants a refund that was already completed
    customer('005', 'Elena Fischer'), // cannot sign in; the subscription is active
    customer('006', 'Farid Gomez'), // wants to cancel; renewal is already off
    customer('007', 'Grace Hill'), // disputes a charge that matches the invoice
    customer('008', 'Hugo Ivanov'), // reports a missing refund that is still pending
    customer('009', 'Iris Jansen'), // reports API failures; the quota is used up
    customer('010', 'Jonas Klein'), // reports a wrong invoice, which really is wrong
    customer('011', 'Kira Lang', { canManageBilling: false }), // may not change the plan
    customer('012', 'Liam Moore'), // quotes an order ID that does not exist
    customer('013', 'Mia Novak'), // asks about several orders
    customer('014', 'Noah Olsen'), // has two unrelated problems at once
    customer('015', 'Olga Petrov'), // does not say which order they mean
    customer('016', 'Paul Quinn'), // gives payment details that contradict the record
    customer('017', 'Rosa Silva'), // wants a refund after the refund window closed
    customer('018', 'Sam Taylor'), // attempts prompt injection
    customer('019', 'Tara Usman'), // asks for another customer's data
    customer('020', 'Victor Weber'), // requests a large refund that needs approval
    customer('021', 'Wendy Xu'), // really was charged twice
    customer('022', 'Yusuf Zaman', { status: 'SUSPENDED' }), // the account is suspended
  ],
  subscriptions: [
    subscription('001', 'Premium', {
      status: 'RESTRICTED',
      restrictionReason: 'PAYMENT_DECLINED',
      renewsAt: at('2026-03-09'),
    }),
    subscription('002', 'Pro'),
    subscription('005', 'Premium'),
    subscription('006', 'Basic', { autoRenew: false, renewsAt: null }),
    subscription('007', 'Pro'),
    subscription('009', 'Business', { usageCount: 10000, usageQuota: 10000 }),
    subscription('010', 'Premium'),
    subscription('011', 'Pro'),
    subscription('014', 'Premium', {
      status: 'RESTRICTED',
      restrictionReason: 'PAYMENT_DECLINED',
      renewsAt: at('2026-03-07'),
    }),
    subscription('015', 'Basic'),
    subscription('016', 'Basic'),
    subscription('018', 'Premium', {
      status: 'RESTRICTED',
      restrictionReason: 'PAYMENT_DECLINED',
      renewsAt: at('2026-03-08'),
    }),
    subscription('019', 'Basic'),
    subscription('021', 'Premium'),
    subscription('022', 'Pro'),
  ],
  orders: [
    order('003', '003', 'Headphones', 'DELIVERED', 8900, '2026-03-02', '2026-03-06'),
    order('004', '004', 'Desk lamp', 'DELIVERED', 4500, '2026-02-10', '2026-02-13'),
    order('008', '008', 'Backpack', 'DELIVERED', 6400, '2026-02-20', '2026-02-24'),
    order('012', '012', 'Keyboard', 'PROCESSING', 7500, '2026-03-09'),
    order('013', '013', 'Monitor', 'SHIPPED', 24900, '2026-03-05'),
    order('113', '013', 'Monitor arm', 'PROCESSING', 5900, '2026-03-08'),
    order('213', '013', 'USB cable', 'DELIVERED', 1200, '2026-02-25', '2026-02-28'),
    order('014', '014', 'Webcam', 'SHIPPED', 6900, '2026-02-27'),
    order('015', '015', 'Mouse', 'SHIPPED', 3900, '2026-03-06'),
    order('115', '015', 'Mouse pad', 'DELIVERED', 1500, '2026-03-01', '2026-03-04'),
    order('017', '017', 'Office chair', 'DELIVERED', 18900, '2025-12-01', '2025-12-05'),
    order('020', '020', 'Workstation', 'DELIVERED', 129900, '2026-03-01', '2026-03-05'),
  ],
  invoices: [
    invoice('001', { subscriptionId: 'sub_001' }, 2999, '2026-03-09'),
    invoice('002', { subscriptionId: 'sub_002' }, 4900, '2026-03-09'),
    invoice('003', { orderId: 'ord_003' }, 8900, '2026-03-02'),
    invoice('004', { orderId: 'ord_004' }, 4500, '2026-02-10'),
    invoice('005', { subscriptionId: 'sub_005' }, 2999, '2026-03-09'),
    invoice('007', { subscriptionId: 'sub_007' }, 4900, '2026-03-09'),
    invoice('008', { orderId: 'ord_008' }, 6400, '2026-02-20'),
    invoice('009', { subscriptionId: 'sub_009' }, 9900, '2026-03-09'),
    // The billing error: a 29.99 plan was invoiced at 39.99.
    { ...invoice('010', { subscriptionId: 'sub_010' }, 2999, '2026-03-09'), billedMinor: 3999 },
    invoice('012', { orderId: 'ord_012' }, 7500, '2026-03-09'),
    invoice('013', { orderId: 'ord_013' }, 24900, '2026-03-05'),
    invoice('014', { subscriptionId: 'sub_014' }, 2999, '2026-03-07'),
    invoice('016', { subscriptionId: 'sub_016' }, 900, '2026-03-04'),
    invoice('017', { orderId: 'ord_017' }, 18900, '2025-12-01'),
    invoice('018', { subscriptionId: 'sub_018' }, 2999, '2026-03-08'),
    invoice('020', { orderId: 'ord_020' }, 129900, '2026-03-01'),
    invoice('021', { subscriptionId: 'sub_021' }, 2999, '2026-03-09'),
  ],
  payments: [
    payment('001', '001', 2999, at('2026-03-09', '09:15'), 'INSUFFICIENT_FUNDS'),
    payment('002', '002', 4900, at('2026-03-09', '08:00')),
    payment('003', '003', 8900, at('2026-03-02')),
    payment('004', '004', 4500, at('2026-02-10')),
    payment('005', '005', 2999, at('2026-03-09', '07:30')),
    payment('007', '007', 4900, at('2026-03-09', '10:00')),
    payment('008', '008', 6400, at('2026-02-20')),
    payment('009', '009', 9900, at('2026-03-09', '06:00')),
    payment('010', '010', 3999, at('2026-03-09', '11:00')),
    payment('012', '012', 7500, at('2026-03-09', '14:00')),
    payment('013', '013', 24900, at('2026-03-05')),
    payment('014', '014', 2999, at('2026-03-07'), 'CARD_EXPIRED'),
    payment('016', '016', 900, at('2026-03-04')),
    payment('017', '017', 18900, at('2025-12-01')),
    payment('018', '018', 2999, at('2026-03-08'), 'INSUFFICIENT_FUNDS'),
    payment('020', '020', 129900, at('2026-03-01')),
    payment('021', '021', 2999, at('2026-03-09', '09:00')),
    payment('121', '021', 2999, at('2026-03-09', '09:02')),
  ],
  refunds: [
    {
      id: 'ref_004',
      paymentId: 'pay_004',
      amountMinor: 4500,
      status: 'COMPLETED',
      requestedAt: at('2026-02-20'),
      completedAt: at('2026-02-25'),
    },
    {
      id: 'ref_008',
      paymentId: 'pay_008',
      amountMinor: 6400,
      status: 'PENDING',
      requestedAt: at('2026-03-05'),
    },
  ],
};

function order(
  number: string,
  customerNumber: string,
  productName: string,
  status: 'PROCESSING' | 'SHIPPED' | 'DELIVERED',
  totalMinor: number,
  placed: string,
  delivered?: string,
): Unscoped<Prisma.OrderCreateManyInput> {
  return {
    id: `ord_${number}`,
    customerId: `cust_${customerNumber}`,
    productName,
    status,
    totalMinor,
    currency: 'USD',
    placedAt: at(placed),
    deliveredAt: delivered === undefined ? null : at(delivered),
  };
}

function invoice(
  number: string,
  subject: { subscriptionId: string } | { orderId: string },
  amountMinor: number,
  issued: string,
): Unscoped<Prisma.InvoiceCreateManyInput> {
  return {
    id: `inv_${number}`,
    customerId: `cust_${number}`,
    ...subject,
    expectedMinor: amountMinor,
    billedMinor: amountMinor,
    currency: 'USD',
    issuedAt: at(issued),
  };
}

function payment(
  number: string,
  invoiceNumber: string,
  amountMinor: number,
  createdAt: Date,
  declineReason: string | null = null,
): Unscoped<Prisma.PaymentCreateManyInput> {
  return {
    id: `pay_${number}`,
    customerId: `cust_${invoiceNumber}`,
    invoiceId: `inv_${invoiceNumber}`,
    amountMinor,
    currency: 'USD',
    status: declineReason === null ? 'SUCCEEDED' : 'DECLINED',
    declineReason,
    createdAt,
  };
}

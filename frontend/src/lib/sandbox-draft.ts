import { formatMoney } from './format';
import { readable } from './labels';
import type { Records, SandboxChanges } from './types';

/** Editable copy of the records. Payments can additionally be marked for duplication. */
export interface Draft {
  records: Records;
  duplicated: string[];
}

export const draftOf = (records: Records): Draft => ({ records, duplicated: [] });

const pairs = <T extends { id: string }>(before: T[], after: T[]): [T, T][] =>
  after.flatMap((item) => {
    const original = before.find(({ id }) => id === item.id);
    return original ? [[original, item] as [T, T]] : [];
  });

/** The edits the visitor made, as the API expects them, and in words. */
export function compareDraft(
  before: Records,
  { records: after, duplicated }: Draft,
): { changes: SandboxChanges; descriptions: string[] } {
  const changes: Required<Omit<SandboxChanges, 'customer'>> & Pick<SandboxChanges, 'customer'> = {
    subscriptions: [],
    orders: [],
    invoices: [],
    payments: [],
  };
  const descriptions: string[] = [];
  const word = (code: string) => readable(code).toLowerCase();

  if (before.customer && after.customer) {
    const { status, canManageBilling } = after.customer;
    const customer = {
      ...(status !== before.customer.status && { status }),
      ...(canManageBilling !== before.customer.canManageBilling && { canManageBilling }),
    };
    if (customer.status) descriptions.push(`account ${word(status)}`);
    if (customer.canManageBilling !== undefined) {
      descriptions.push(`billing permission ${canManageBilling ? 'granted' : 'removed'}`);
    }
    if (Object.keys(customer).length > 0) changes.customer = customer;
  }
  for (const [old, { id, status, autoRenew, usage }] of pairs(
    before.subscriptions,
    after.subscriptions,
  )) {
    const change = {
      ...(status !== old.status && { status }),
      ...(autoRenew !== old.autoRenew && { autoRenew }),
      ...(usage.count !== old.usage.count && { usageCount: usage.count }),
    };
    if (change.status) descriptions.push(`${id} ${word(status)}`);
    if (change.autoRenew !== undefined) {
      descriptions.push(`${id} renewal ${autoRenew ? 'on' : 'off'}`);
    }
    if (change.usageCount !== undefined) descriptions.push(`${id} used ${usage.count} requests`);
    if (Object.keys(change).length > 0) changes.subscriptions.push({ id, ...change });
  }
  for (const [old, { id, status, deliveredAt }] of pairs(before.orders, after.orders)) {
    const moved = deliveredAt?.slice(0, 10) !== old.deliveredAt?.slice(0, 10);
    const change = {
      ...(status !== old.status && { status }),
      ...(status === 'DELIVERED' && deliveredAt && moved && { deliveredAt }),
    };
    if (change.status) descriptions.push(`${id} ${word(status)}`);
    if (change.deliveredAt) descriptions.push(`${id} delivered on ${deliveredAt?.slice(0, 10)}`);
    if (Object.keys(change).length > 0) changes.orders.push({ id, ...change });
  }
  for (const [old, { id, billed }] of pairs(before.invoices, after.invoices)) {
    if (billed.amountMinor === old.billed.amountMinor) continue;
    changes.invoices.push({ id, billedMinor: billed.amountMinor });
    descriptions.push(`${id} billed ${formatMoney(billed)}`);
  }
  for (const [old, payment] of pairs(before.payments, after.payments)) {
    const { id, status, amountMinor } = payment;
    const change = {
      ...(status !== old.status && { status }),
      ...(amountMinor !== old.amountMinor && { amountMinor }),
      ...(duplicated.includes(id) && { duplicate: true }),
    };
    if (change.status) descriptions.push(`${id} ${word(status)}`);
    if (change.amountMinor !== undefined) descriptions.push(`${id} ${formatMoney(payment)}`);
    if (change.duplicate) descriptions.push(`${id} paid twice`);
    if (Object.keys(change).length > 0) changes.payments.push({ id, ...change });
  }
  return { changes, descriptions };
}

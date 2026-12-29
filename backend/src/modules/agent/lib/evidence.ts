import type { Evidence, OrderEvidence, Situation } from '../types';

const mergeById = <T extends { id: string }>(a?: T[], b?: T[]): T[] | undefined =>
  a || b
    ? [...new Map([...(a ?? []), ...(b ?? [])].map((item) => [item.id, item])).values()]
    : undefined;

export function mergeEvidence(a: Evidence, b: Evidence): Evidence {
  const merged: Evidence = { ...a, ...b };
  const subscriptions = mergeById(a.subscriptions, b.subscriptions);
  const payments = mergeById(a.payments, b.payments);
  const invoices = mergeById(a.invoices, b.invoices);
  const orders = mergeById(a.orders, b.orders);
  const policies = mergeById(a.policies, b.policies);
  if (subscriptions) merged.subscriptions = subscriptions;
  if (payments) merged.payments = payments;
  if (invoices) merged.invoices = invoices;
  if (orders) merged.orders = orders;
  if (policies) merged.policies = policies;
  if (a.notFound || b.notFound) {
    merged.notFound = [...new Set([...(a.notFound ?? []), ...(b.notFound ?? [])])];
  }
  return merged;
}

export type OrderSelection =
  | { kind: 'selected'; order: OrderEvidence }
  | { kind: 'not_found'; id: string }
  | { kind: 'ambiguous'; orders: OrderEvidence[] }
  | { kind: 'none' };

/** Which order the customer means: by ID, by product name, or because there is only one. */
export function selectOrder({ evidence, entities, message }: Situation): OrderSelection {
  const orders = evidence.orders ?? [];
  const missing = entities.orderIds.find((id) => evidence.notFound?.includes(id));
  if (missing !== undefined) return { kind: 'not_found', id: missing };

  const quoted = orders.filter(({ id }) => entities.orderIds.includes(id));
  const text = message.toLowerCase();
  const named = orders.filter(({ productName }) => text.includes(productName.toLowerCase()));
  for (const candidates of [quoted, named, orders]) {
    const [first, ...others] = candidates;
    if (first && others.length === 0) return { kind: 'selected', order: first };
    if (first) return { kind: 'ambiguous', orders: candidates };
  }
  return { kind: 'none' };
}

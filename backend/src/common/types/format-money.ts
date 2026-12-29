import type { Money } from './money';

export function formatMoney({ amountMinor, currency }: Money): string {
  return `${(amountMinor / 100).toFixed(2)} ${currency}`;
}

export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

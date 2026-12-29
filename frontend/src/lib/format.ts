import type { Money } from './types';

export const formatMoney = ({ amountMinor, currency }: Money): string =>
  `${(amountMinor / 100).toFixed(2)} ${currency}`;

/** The date part of an ISO string, in UTC like the business rules. */
export const formatDate = (iso: string): string => iso.slice(0, 10);

export const formatTime = (iso: string): string =>
  new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export const formatPercent = (value: number | null): string =>
  value === null ? 'n/a' : `${(value * 100).toFixed(1)}%`;

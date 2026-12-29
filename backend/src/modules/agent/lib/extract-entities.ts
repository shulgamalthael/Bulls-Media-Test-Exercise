import type { Money } from '../../../common/types/money';
import type { Entities } from '../types';

const IDENTIFIER = /\b(cust|ord|pay|txn|sub|inv|ref)[_-]([a-z0-9]*\d[a-z0-9]*)\b/gi;
const NUMBERED_ORDER = /\border\s*(?:number|no\.?|id)?\s*#?\s*(\d{3,12})\b/gi;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const AMOUNT =
  /([$€£])\s?(\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d+(?:[.,]\d{2})?)|\b(\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d+(?:[.,]\d{2})?)\s?(usd|eur|gbp|dollars?|euros?|pounds?)\b/gi;
const PLAN =
  /\b(Premium|Pro|Basic|Business)\b(?=\s+(?:plan|subscription|account|membership|features|tier))|\b(?:for|to|from|on|my|the|outgrown|one)\s+(Premium|Pro|Basic|Business)\b|\b(Premium|Pro)\b/g;
const MONTHS =
  'january february march april may june july august september october november december';
const ISO_DATE = /\b(20\d{2}-\d{2}-\d{2})\b/g;
const DAY_MONTH = new RegExp(
  `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS.replaceAll(' ', '|')})\\b`,
  'gi',
);
const MONTH_DAY = new RegExp(
  `\\b(${MONTHS.replaceAll(' ', '|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`,
  'gi',
);

const CURRENCIES: Record<string, string> = {
  $: 'USD',
  usd: 'USD',
  dollar: 'USD',
  '€': 'EUR',
  eur: 'EUR',
  euro: 'EUR',
  '£': 'GBP',
  gbp: 'GBP',
  pound: 'GBP',
};
const WEEKDAYS = 'sunday monday tuesday wednesday thursday friday saturday';
const PAST_WEEKDAY = new RegExp(`\\b(?:on|last)\\s+(${WEEKDAYS.replaceAll(' ', '|')})\\b`, 'gi');
/** "on the 5th" without a month means the most recent 5th. */
const ORDINAL_DAY = new RegExp(
  `\\bon the (\\d{1,2})(?:st|nd|rd|th)\\b(?!\\s+(?:of\\s+)?(?:${MONTHS.replaceAll(' ', '|')}))`,
  'gi',
);
const DAY_MS = 24 * 60 * 60 * 1000;

const unique = (values: string[]): string[] => [...new Set(values)];

/** Finds identifiers, amounts and dates with fixed patterns. No machine learning is involved. */
export function extractEntities(message: string, asOf: Date): Entities {
  const ids: Record<string, string[]> = {};
  for (const [, prefix = '', rest = ''] of message.matchAll(IDENTIFIER)) {
    const kind = prefix.toLowerCase();
    (ids[kind] ??= []).push(`${kind}_${rest.toLowerCase()}`);
  }
  const numberedOrders = [...message.matchAll(NUMBERED_ORDER)].map(([, n = '']) => `ord_${n}`);
  return {
    customerIds: unique(ids.cust ?? []),
    orderIds: unique([...(ids.ord ?? []), ...numberedOrders]),
    paymentIds: unique([...(ids.pay ?? []), ...(ids.txn ?? [])]),
    subscriptionIds: unique(ids.sub ?? []),
    invoiceIds: unique(ids.inv ?? []),
    refundIds: unique(ids.ref ?? []),
    emails: unique((message.match(EMAIL) ?? []).map((email) => email.toLowerCase())),
    amounts: extractAmounts(message),
    dates: extractDates(message, asOf),
    productNames: unique(
      [...message.matchAll(PLAN)].map(([, before, after, alone]) => before ?? after ?? alone ?? ''),
    ),
  };
}

function extractAmounts(message: string): Money[] {
  return [...message.matchAll(AMOUNT)].flatMap(([, symbol, first, second, word]) => {
    const key = (symbol ?? word ?? '').toLowerCase().replace(/s$/, '');
    const currency = CURRENCIES[key];
    const digits = (first ?? second ?? '').replace(/,(?=\d{3})/g, '').replace(',', '.');
    return currency ? [{ amountMinor: Math.round(Number(digits) * 100), currency }] : [];
  });
}

function extractDates(message: string, asOf: Date): string[] {
  const iso = (time: number): string => new Date(time).toISOString().slice(0, 10);
  const dates = [...message.matchAll(ISO_DATE)].map(([date]) => date);
  if (/\btoday\b|\bthis morning\b/i.test(message)) dates.push(iso(asOf.getTime()));
  if (/\byesterday\b|\blast night\b/i.test(message)) dates.push(iso(asOf.getTime() - DAY_MS));

  for (const [, name = ''] of message.matchAll(PAST_WEEKDAY)) {
    const daysAgo = (asOf.getUTCDay() - WEEKDAYS.split(' ').indexOf(name.toLowerCase()) + 7) % 7;
    dates.push(iso(asOf.getTime() - (daysAgo || 7) * DAY_MS));
  }
  for (const [, day = ''] of message.matchAll(ORDINAL_DAY)) {
    const monthOffset = Number(day) > asOf.getUTCDate() ? -1 : 0;
    const month = asOf.getUTCMonth() + monthOffset;
    const time = Date.UTC(asOf.getUTCFullYear(), month, Number(day));
    if (new Date(time).getUTCDate() === Number(day)) dates.push(iso(time));
  }

  const named = [
    ...[...message.matchAll(DAY_MONTH)].map(([, day, month]) => [day, month]),
    ...[...message.matchAll(MONTH_DAY)].map(([, month, day]) => [day, month]),
  ];
  for (const [day = '', month = ''] of named) {
    const index = MONTHS.split(' ').indexOf(month.toLowerCase());
    let time = Date.UTC(asOf.getUTCFullYear(), index, Number(day));
    // Customers talk about the past, so a date still ahead means last year.
    if (time > asOf.getTime()) time = Date.UTC(asOf.getUTCFullYear() - 1, index, Number(day));
    if (new Date(time).getUTCMonth() === index) dates.push(iso(time));
  }
  return unique(dates.filter((date) => !Number.isNaN(Date.parse(date))));
}

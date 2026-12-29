export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

const SECRET_KEY = /pass(word|code)|secret|token|api_?key|authorization|cookie/i;
const EMAIL = /([\w.+-])[\w.+-]*@([\w-]+(?:\.[\w-]+)+)/g;
const CARD_NUMBER = /\b\d(?:[ -]?\d){12,18}\b/g;
const MAX_STRING = 500;
const MAX_ITEMS = 50;
const MAX_DEPTH = 6;

/** Makes a value safe to store in the audit trail: masks private data and bounds its size. */
export function sanitize(value: unknown, depth = 0): Json {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return sanitizeText(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object') return `[${typeof value}]`;
  if (depth >= MAX_DEPTH) return '[truncated]';
  if (Array.isArray(value)) {
    return value.slice(0, MAX_ITEMS).map((item) => sanitize(item, depth + 1));
  }
  return Object.fromEntries(
    Object.entries(value)
      .slice(0, MAX_ITEMS)
      .map(([key, item]) => [
        sanitizeText(key),
        SECRET_KEY.test(key) ? '[redacted]' : sanitize(item, depth + 1),
      ]),
  );
}

export const maskPrivateData = (text: string): string =>
  text.replace(EMAIL, '$1***@$2').replace(CARD_NUMBER, '[card number]');

export function sanitizeText(text: string): string {
  // Masked before truncation, so that a cut cannot leave part of an address unmasked.
  const masked = maskPrivateData(text);
  return masked.length > MAX_STRING ? `${masked.slice(0, MAX_STRING)}…` : masked;
}

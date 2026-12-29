const MAX_SEGMENTS = 4;
const MIN_WORDS = 3;

/** Splits a message into parts that may each carry an intent, since the model returns only one. */
export function splitMessage(message: string): string[] {
  const parts = message
    .split(/(?<=[.!?])\s+|\s+(?:and|but) also\s+|\s*;\s*|\n+/i)
    .map((part) => part.trim())
    .filter((part) => part.split(/\s+/).length >= MIN_WORDS);
  return parts.length > 1 ? parts.slice(0, MAX_SEGMENTS) : [];
}

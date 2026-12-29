import type { Policy } from '../types';

const STOP_WORDS = new Set(
  'a an and are be been but can did do does for from has have how i if in is it me my no not of on or our that the there this to was we what when why will with you your'.split(
    ' ',
  ),
);
const TITLE_OR_KEYWORD_WEIGHT = 3;

function tokenize(text: string): string[] {
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return words.filter((word) => !STOP_WORDS.has(word)).map(stem);
}

/** Crude suffix stripping, enough to match "refunds" with "refund" in a small policy set. */
function stem(word: string): string {
  return word.length > 4 ? word.replace(/(?:ing|ed|es|s|e)$/, '') : word;
}

/** Policies that share words with the query, best match first. */
export function searchPolicies(
  policies: readonly Policy[],
  query: string,
  limit: number,
): Policy[] {
  const terms = new Set(tokenize(query));
  return policies
    .map((policy) => {
      const strong = new Set(tokenize([policy.title, ...policy.keywords].join(' ')));
      const body = new Set(tokenize(policy.body));
      let score = 0;
      for (const term of terms) {
        if (strong.has(term)) score += TITLE_OR_KEYWORD_WEIGHT;
        else if (body.has(term)) score += 1;
      }
      return { policy, score };
    })
    .filter(({ score }) => score > 0)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ policy }) => policy);
}

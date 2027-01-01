import { likeness } from "./likeness";

const ALIKE = 0.75;
// Shorter words are one letter from too many others.
const SHORTEST = 4;

const vocabularies = new WeakMap<object, Map<string, number>>();

// Every word the entries use, with how often. Kept per list, as it takes a pass
// over all of it.
function vocabulary<Entry>(
  entries: Entry[],
  textOf: (entry: Entry) => string,
): Map<string, number> {
  const known = vocabularies.get(entries);
  if (known) return known;
  const counts = new Map<string, number>();
  for (const entry of entries) {
    for (const [word] of textOf(entry).toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)) {
      if (word.length >= SHORTEST) counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  vocabularies.set(entries, counts);
  return counts;
}

function closestWord(word: string, words: Map<string, number>): string | null {
  let best: string | null = null;
  let bestAlike = 0;
  let bestCount = 0;
  for (const [candidate, count] of words) {
    if (Math.abs(candidate.length - word.length) > word.length * (1 - ALIKE) + 1) continue;
    const alike = likeness(word, candidate);
    if (alike < ALIKE) continue;
    if (alike > bestAlike || (alike === bestAlike && count > bestCount)) {
      best = candidate;
      bestAlike = alike;
      bestCount = count;
    }
  }
  return best;
}

type Correction = { missing: string; shown: string };
export type CorrectedWords = { words: string[]; correction?: Correction };

// Swaps each word that is found nowhere for the closest one that is, and says
// which. A word close to nothing stays, and finds nothing.
export function correctWords<Entry>(
  words: string[],
  entries: Entry[],
  textOf: (entry: Entry) => string,
  isFound: (word: string) => boolean,
): CorrectedWords {
  const missing: string[] = [];
  const shown: string[] = [];
  const corrected = words.map((word) => {
    if (word.length < SHORTEST || isFound(word)) return word;
    const closest = closestWord(word, vocabulary(entries, textOf));
    if (!closest) return word;
    missing.push(word);
    shown.push(closest);
    return closest;
  });
  if (missing.length === 0) return { words };
  return {
    words: corrected,
    correction: { missing: missing.join(" "), shown: shown.join(" ") },
  };
}

export const correctionLead = ({ missing, shown }: Correction) => ({
  text: `Nothing for “${missing}”. Showing`,
  strong: shown,
});

// The sentence holding character `at` of a reading, cut where speechPieces
// cuts them: at a stop followed by a space, or at a line break.
const STOP = /[.!?…]+["')\]”’]*(?=\s)|\n/g;

function sentenceBounds(text: string, at: number): [number, number] {
  let start = 0;
  for (const m of text.matchAll(STOP)) {
    const end = m.index + m[0].length;
    if (end > at) return [start, end];
    start = end;
  }
  return [start, text.length];
}

export function sentenceAt(text: string, at: number): string {
  const [start, end] = sentenceBounds(text, at);
  return text.slice(start, end).trim();
}

/** That sentence around the word starting at `at`, the one being heard. */
export function heardSentence(text: string, at: number): { before: string; word: string; after: string } {
  const [start, end] = sentenceBounds(text, at);
  const rest = text.slice(at, end);
  const wordEnd = rest.search(/\s/);
  const word = wordEnd === -1 ? rest : rest.slice(0, wordEnd);
  return {
    before: text.slice(start, at).trimStart(),
    word,
    after: text.slice(at + word.length, end).trimEnd(),
  };
}

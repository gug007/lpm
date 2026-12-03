// The sentence holding character `at` of a reading, cut where speechPieces
// cuts them: at a stop followed by a space, or at a line break.
const STOP = /[.!?…]+["')\]”’]*(?=\s)|\n/g;

export function sentenceAt(text: string, at: number): string {
  let start = 0;
  for (const m of text.matchAll(STOP)) {
    const end = m.index + m[0].length;
    if (end > at) return text.slice(start, end).trim();
    start = end;
  }
  return text.slice(start).trim();
}

import { endsSentence } from "./sentenceStop";

// Kokoro hands over nothing until it has made the audio of a whole paragraph,
// and it's only cut at line breaks. So a long first paragraph is broken after
// its opening sentences: the break takes a space's place, which leaves every
// word where it was. Each piece is long enough to still be heard while the next
// is made.
const PIECES = [60, 180];

// A stop with a capital or a number after it.
const SENTENCE_END = /[.!?…]+["')\]”’]*(?= ["'“‘([]*[\p{Lu}\p{N}])/gu;

export function soonerStart(text: string): string {
  let out = text;
  let from = 0;
  for (const least of PIECES) {
    const line = out.indexOf("\n", from);
    const paragraph = out.slice(from, line < 0 ? undefined : line);
    const end = sentenceEnd(paragraph, least);
    if (end === null) break;
    out = `${out.slice(0, from + end)}\n${out.slice(from + end + 1)}`;
    from += end + 1;
  }
  return out;
}

function sentenceEnd(paragraph: string, least: number): number | null {
  let start = 0;
  for (const m of paragraph.matchAll(SENTENCE_END)) {
    const end = m.index + m[0].length;
    if (!endsSentence(paragraph, start, m.index, end + 1)) continue;
    if (end >= least) return end;
    start = end + 1;
  }
  return null;
}

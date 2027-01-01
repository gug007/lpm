import { endsSentence } from "./sentenceStop";
import type { Span } from "./timedWords";

// Where a reading is cut into requests for an engine that hands back one clip
// per request and no word timings. The first `alone` pieces are one sentence
// each, so the voice starts soon; the rest are whole sentences up to `max`
// characters, short enough that words spread evenly over a clip stay close to
// where they're heard.
const MAX = 280;

export function speechPieces(text: string, max = MAX, alone = 1): Span[] {
  const pieces: Span[] = [];
  let current: Span | null = null;
  for (const sentence of sentences(text)) {
    for (const part of cut(text, sentence, max)) {
      if (current && pieces.length >= alone && part.end - current.start <= max) {
        current.end = part.end;
        continue;
      }
      if (current) pieces.push(current);
      current = { ...part };
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

// Sentences end at a stop followed by a space, or at a line break.
function sentences(text: string): Span[] {
  const out: Span[] = [];
  const end = /[.!?…]+["')\]”’]*(?=\s)|\n/g;
  let start = 0;
  for (let m = end.exec(text); m; m = end.exec(text)) {
    if (m[0] !== "\n" && !endsSentence(text, start, m.index, pastSpace(text, m.index + m[0].length))) continue;
    push(text, out, start, m.index + m[0].length);
    start = m.index + m[0].length;
  }
  push(text, out, start, text.length);
  return out;
}

// The line's next word; a line break ends the sentence by itself.
function pastSpace(text: string, at: number): number {
  while (at < text.length && text[at] !== "\n" && /\s/.test(text[at])) at++;
  return at;
}

function push(text: string, out: Span[], start: number, end: number) {
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  if (end > start) out.push({ start, end });
}

// A sentence longer than `max`, cut at the last space that fits.
function cut(text: string, span: Span, max: number): Span[] {
  const out: Span[] = [];
  let start = span.start;
  while (span.end - start > max) {
    const space = text.lastIndexOf(" ", start + max);
    const end = space > start ? space : start + max;
    push(text, out, start, end);
    start = end;
  }
  push(text, out, start, span.end);
  return out;
}

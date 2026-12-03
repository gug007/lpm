// When each word of a clip is heard. Kokoro says when it speaks each token;
// OpenAI says nothing, so its words are spread over the part of the clip that
// has sound in it, by how long each takes to say. Its clips are a sentence or
// two (see speechPieces), which keeps that guess from drifting far.

export interface Span {
  start: number;
  end: number;
}

export interface TimedWord extends Span {
  /** Seconds into its clip when the word starts being heard. */
  at: number;
}

/** A token Kokoro spoke and when: its text, then start and end in seconds. */
export type SpokenToken = [text: string, start: number, end: number];

export const SPEAKABLE = /[\p{L}\p{N}]/u;
// A token found further on than this belongs to some other word.
const MAX_TOKEN_SKIP = 80;
// A pause further than this from where the estimate puts a comma is some other pause.
const MAX_PAUSE_OFF = 0.9;
export const STOP = /[.!?…]["')\]”’]*$/;
const COMMA = /[,;:]["')\]”’]*$/;

export function wordsIn(text: string, from: number, to: number): Span[] {
  const out: Span[] = [];
  const word = /\S+/g;
  word.lastIndex = from;
  for (let m = word.exec(text); m && m.index < to; m = word.exec(text)) {
    out.push({ start: m.index, end: Math.min(m.index + m[0].length, to) });
  }
  return out;
}

/**
 * Kokoro's timings laid on the words they belong to. A token can be part of a
 * word ("do" of "don't") or punctuation; a word keeps its first token's start.
 * Null when none of the tokens could be found in the text.
 */
export function timesFromTokens(text: string, words: Span[], tokens: SpokenToken[]): TimedWord[] | null {
  if (words.length === 0) return null;
  const at: (number | null)[] = words.map(() => null);
  let cursor = words[0].start;
  let w = 0;
  for (const [token, start] of tokens) {
    if (!SPEAKABLE.test(token)) continue;
    const found = text.indexOf(token, cursor);
    if (found < 0 || found - cursor > MAX_TOKEN_SKIP) continue;
    while (w < words.length && words[w].end <= found) w++;
    if (w === words.length) break;
    at[w] ??= start;
    cursor = found + token.length;
  }
  if (at.every((t) => t === null)) return null;
  const last = tokens.findLast(([token]) => SPEAKABLE.test(token));
  return fillGaps(text, words, at, last ? last[2] : 0);
}

/**
 * Words spread over the clip's sound, anchored at its pauses: each pause is
 * matched, in order, to the punctuation the estimate puts nearest it, so the
 * guess starts afresh after every comma rather than drifting through a sentence.
 */
export function estimateWithPauses(
  text: string,
  words: Span[],
  [from, to]: [number, number],
  pauses: [number, number][],
): TimedWord[] {
  const plain = estimateTimes(text, words, from, to);
  const anchors: { word: number; start: number; end: number }[] = [];
  let next = 0;
  for (const [start, end] of pauses) {
    let best = -1;
    for (let i = next; i < words.length - 1; i++) {
      if (!pauseAfter(text, words[i])) continue;
      const off = Math.abs(plain[i + 1].at - (start + end) / 2);
      if (off <= MAX_PAUSE_OFF && (best < 0 || off < Math.abs(plain[best + 1].at - (start + end) / 2))) best = i;
    }
    if (best < 0) continue;
    anchors.push({ word: best, start, end });
    next = best + 1;
  }
  const out: TimedWord[] = [];
  let first = 0;
  let t = from;
  for (const anchor of [...anchors, { word: words.length - 1, start: to, end: to }]) {
    out.push(...estimateTimes(text, words.slice(first, anchor.word + 1), t, anchor.start));
    first = anchor.word + 1;
    t = anchor.end;
  }
  return out;
}

/** Words spread over `[from, to]` seconds by how long each takes to say. */
export function estimateTimes(text: string, words: Span[], from: number, to: number): TimedWord[] {
  const weights = words.map((w, i) => sayingWeight(text, w, i === words.length - 1));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const span = Math.max(0, to - from);
  let before = 0;
  return words.map((w, i) => {
    const at = from + (span * before) / total;
    before += weights[i];
    return { ...w, at };
  });
}

/** The word being heard `time` seconds into the clip — its first before it starts. */
export const wordAt = (words: TimedWord[], time: number) => lastAtOrBefore(words, (w) => w.at, time);

/** The last of `items`, in order of `key`, that is at or before `x` — the first when none is. */
export function lastAtOrBefore<T>(items: T[], key: (item: T) => number, x: number): T | null {
  if (items.length === 0) return null;
  let lo = 0;
  let hi = items.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (key(items[mid]) <= x) lo = mid;
    else hi = mid - 1;
  }
  return items[lo];
}

// Words no token reached share the time between the ones on either side.
function fillGaps(text: string, words: Span[], at: (number | null)[], end: number): TimedWord[] {
  const out: TimedWord[] = [];
  let i = 0;
  while (i < words.length) {
    if (at[i] !== null) {
      out.push({ ...words[i], at: at[i]! });
      i++;
      continue;
    }
    let j = i;
    while (j < words.length && at[j] === null) j++;
    const from = i > 0 ? out[i - 1].at : 0;
    const to = j < words.length ? at[j]! : Math.max(end, from);
    const run = words.slice(i - (i > 0 ? 1 : 0), j);
    const spread = estimateTimes(text, run, from, to);
    out.push(...spread.slice(i > 0 ? 1 : 0));
    i = j;
  }
  return out;
}

// Roughly syllables, then the pause a speaker leaves after the word.
function sayingWeight(text: string, w: Span, last: boolean): number {
  const word = text.slice(w.start, w.end);
  const letters = word.match(/\p{L}/gu)?.length ?? 0;
  const digits = word.match(/\p{N}/gu)?.length ?? 0;
  const vowels = word.match(/[aeiouy]+/gi)?.length ?? 0;
  const spelled = /^\p{Lu}{2,5}s?$/u.test(word.replace(/[^\p{L}]/gu, ""));
  const syllables = spelled ? letters : vowels > 0 ? vowels : Math.ceil(letters / 3);
  return 0.6 + Math.max(letters > 0 ? 1 : 0, syllables) + digits + (last ? 0 : pauseAfter(text, w));
}

// The pause after a word, in the same units: a stop or line end, a comma, or none.
function pauseAfter(text: string, w: Span): number {
  const word = text.slice(w.start, w.end);
  return text[w.end] === "\n" || STOP.test(word) ? 2 : COMMA.test(word) ? 1.2 : 0;
}

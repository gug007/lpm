// When each word of a clip is heard. Kokoro says when it speaks each token;
// OpenAI says nothing, so its words are spread between the pauses heard in the
// clip (see pauseAnchors), by how long each takes to say. Its clips are a few
// sentences at most (see speechPieces), which keeps that guess from drifting far.

import { anchorPauses, type WordCost } from "./pauseAnchors";
import { syllables } from "./syllables";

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
export const STOP = /[.!?…]["')\]”’]*$/;
const COMMA = /[,;:]["')\]”’]*$/;
const OPENS = /["'(\[“‘]/;
const CLOSES = /["')\]”’]$/;
const BRACKET_PAUSE = 0.3;
const PLAIN_PAUSE = 1.5;
const MISSED_STOP = 1;
const MISSED_COMMA = 0.3;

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
 * laid after the word it most likely follows (see pauseAnchors), so the guess
 * starts afresh after every pause rather than drifting through a clip.
 */
export function estimateWithPauses(
  text: string,
  words: Span[],
  [from, to]: [number, number],
  pauses: [number, number][],
): TimedWord[] {
  const costs = words.map((w, i) => wordCost(text, w, words[i + 1]));
  const anchors = anchorPauses(costs, [from, to], pauses);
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
export function lastAtOrBefore<T>(items: readonly T[], key: (item: T) => number, x: number): T | null {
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
  return saying(text.slice(w.start, w.end)) + (last ? 0 : pauseAfter(text, w));
}

const saying = (word: string) => 0.6 + (SPEAKABLE.test(word) ? Math.max(1, syllables(word)) : 0);

// A heard pause is cheap after punctuation or at a bracket or quote, dear
// anywhere else; no pause at the end of a sentence is dear too.
function wordCost(text: string, w: Span, next: Span | undefined): WordCost {
  const rest = pauseAfter(text, w);
  const word = text.slice(w.start, w.end);
  const opens = next !== undefined && OPENS.test(text[next.start]);
  const pause = rest > 0 ? 0 : opens || CLOSES.test(word) ? BRACKET_PAUSE : PLAIN_PAUSE;
  return { say: saying(word), rest, pause, noPause: rest >= 2 ? MISSED_STOP : rest > 0 ? MISSED_COMMA : 0 };
}

// The pause after a word, in the same units: a stop or line end, a comma, or none.
function pauseAfter(text: string, w: Span): number {
  const word = text.slice(w.start, w.end);
  return text[w.end] === "\n" || STOP.test(word) ? 2 : COMMA.test(word) ? 1.2 : 0;
}

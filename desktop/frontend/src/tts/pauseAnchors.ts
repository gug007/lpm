// Which word each pause heard in a clip comes after. Most pauses fall where the
// text has punctuation, but not all of them: a voice also pauses before a
// bracket, around a quote or between the items of a list, and can run through a
// comma. So no pause is simply taken to the nearest punctuation: every way of
// laying the pauses between the words is weighed at once, and the one that keeps
// the voice at its steadiest pace from pause to pause, with its pauses where the
// text gives reason for one, wins.

export interface WordCost {
  /** How long the word takes to say. */
  say: number;
  /** The short pause after the word when no pause is heard there, in the same units. */
  rest: number;
  /** What a heard pause right after the word costs. */
  pause: number;
  /** What hearing no pause right after the word costs. */
  noPause: number;
}

export interface Anchor {
  /** The word the pause comes after. */
  word: number;
  start: number;
  end: number;
}

// A pause left inside a stretch of speech rather than put between two words.
const DROP = 3;
const MIN_STRETCH = 0.01;

export function anchorPauses(words: WordCost[], span: [number, number], pauses: [number, number][]): Anchor[] {
  if (words.length < 2 || pauses.length === 0) return [];
  const say = sums(words.map((w) => w.say));
  const rest = sums(words.map((w) => w.rest));
  const quiet = sums(words.map((w) => w.noPause));
  const fit: Fit = {
    words,
    span,
    pauses,
    weight: (a, b) => say[b + 1] - say[a] + rest[b] - rest[a],
    unpaused: (a, b) => quiet[b] - quiet[a],
  };
  const silent = pauses.reduce((total, [start, end]) => total + end - start, 0);
  let anchors = layOut(fit, (span[1] - span[0] - silent) / fit.weight(0, words.length - 1));
  anchors = layOut(fit, paceOf(fit, anchors));
  return anchors;
}

interface Fit {
  words: WordCost[];
  span: [number, number];
  pauses: [number, number][];
  /** How long words a..b take to say, the short pauses between them included. */
  weight: (a: number, b: number) => number;
  /** What hearing no pause between words a..b costs. */
  unpaused: (a: number, b: number) => number;
}

function sums(values: number[]): number[] {
  const out = [0];
  for (const v of values) out.push(out[out.length - 1] + v);
  return out;
}

// Seconds per unit of saying, over the stretches the anchors cut the clip into.
function paceOf(fit: Fit, anchors: Anchor[]): number {
  let seconds = 0;
  let weight = 0;
  let first = 0;
  let t = fit.span[0];
  for (const anchor of [...anchors, { word: fit.words.length - 1, start: fit.span[1], end: fit.span[1] }]) {
    seconds += anchor.start - t;
    weight += fit.weight(first, anchor.word);
    first = anchor.word + 1;
    t = anchor.end;
  }
  return seconds / weight;
}

// The best layout at `pace`: best[j][g] is the cheapest way to have heard the
// clip up to pause j, with pause j after word g.
function layOut(fit: Fit, pace: number): Anchor[] {
  const { words, span, pauses } = fit;
  const n = words.length;
  const m = pauses.length;
  const stretch = (a: number, b: number, from: number, to: number) => {
    const weight = fit.weight(a, b);
    const off = Math.log(Math.max(MIN_STRETCH, to - from) / (pace * weight));
    return Math.sqrt(weight) * off * off + fit.unpaused(a, b);
  };
  const best: number[][] = [];
  const back: ([number, number] | null)[][] = [];
  for (let j = 0; j < m; j++) {
    best.push(new Array(n - 1).fill(Infinity));
    back.push(new Array(n - 1).fill(null));
    for (let g = 0; g < n - 1; g++) {
      let cost = stretch(0, g, span[0], pauses[j][0]) + DROP * j;
      let from: [number, number] | null = null;
      for (let pj = 0; pj < j; pj++) {
        for (let pg = 0; pg < g; pg++) {
          if (best[pj][pg] === Infinity) continue;
          const c = best[pj][pg] + stretch(pg + 1, g, pauses[pj][1], pauses[j][0]) + DROP * (j - pj - 1);
          if (c < cost) {
            cost = c;
            from = [pj, pg];
          }
        }
      }
      best[j][g] = cost + words[g].pause;
      back[j][g] = from;
    }
  }
  let cost = stretch(0, n - 1, span[0], span[1]) + DROP * m;
  let last: [number, number] | null = null;
  for (let j = 0; j < m; j++) {
    for (let g = 0; g < n - 1; g++) {
      const c = best[j][g] + stretch(g + 1, n - 1, pauses[j][1], span[1]) + DROP * (m - 1 - j);
      if (c < cost) {
        cost = c;
        last = [j, g];
      }
    }
  }
  const anchors: Anchor[] = [];
  for (let at = last; at; at = back[at[0]][at[1]]) {
    anchors.unshift({ word: at[1], start: pauses[at[0]][0], end: pauses[at[0]][1] });
  }
  return anchors;
}

/** How tall the prompt line is at no zoom, its border under it included. */
export const PIN_HEIGHT = 33;
/** Room above a row brought to the top. */
export const ABOVE_ROW = 12;

// A row brought to the top can stop short of it by a fraction: WebKit scrolls
// to whole pixels, and at a zoom the row's place isn't one.
const SLACK = 1;

/** Prompts by their row's index. */
export interface PromptLine {
  /** The prompt the line shows; null for no line. */
  at: number | null;
  /** Where Previous and Next lead; null when there's nowhere to go. */
  before: number | null;
  after: number | null;
}

export interface PromptLineView {
  /** How far the chat is scrolled, and how far it can be. */
  top: number;
  max: number;
  /** The line's height, over the top of the chat. */
  bar: number;
  /** There's a line at the chat's start too. */
  always: boolean;
}

/**
 * What the line says over the prompt rows `prompts` (their indexes, in order):
 * the prompt of the turn being read where a row brought to the top lands, under
 * the line. It stays while that prompt shows, so stepping from one to the next
 * never takes the buttons from under the pointer. Only at the chat's start,
 * with the first prompt still in view, is there none, unless `always`.
 * Previous goes to the turn's own prompt first, then to the one before. Next at
 * the chat's start leads past a first prompt that's all but at the line already.
 */
export function promptLine(
  prompts: readonly number[],
  rows: readonly ({ start: number; end: number } | undefined)[],
  { top, max, bar, always }: PromptLineView,
): PromptLine {
  const line = top + bar + ABOVE_ROW;
  let lo = 0;
  let hi = prompts.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const start = rows[prompts[mid]]?.start;
    if (start !== undefined && start <= line + SLACK) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  const own = rows[prompts[found]];
  const passed = own !== undefined && own.start < line - SLACK;
  const first = rows[prompts[0]];
  const next = found < 0 && first !== undefined && first.start <= line + bar * 2 ? 1 : found + 1;
  const started = found > 0 || (own !== undefined && own.end <= top + bar);
  return {
    at: started || always ? (prompts[Math.max(found, 0)] ?? null) : null,
    before: top > 0 ? (prompts[passed ? found : found - 1] ?? null) : null,
    after: top < max - SLACK ? (prompts[next] ?? null) : null,
  };
}

/** How tall the pinned prompt's bar is at no zoom, its line under it included. */
export const PIN_HEIGHT = 33;
/** Room above a row brought to the top. */
export const ABOVE_ROW = 12;

// A row brought to `line` can stop short of it by a fraction: WebKit scrolls
// to whole pixels, and at a zoom the row's place isn't one.
const SLACK = 1;

/**
 * Of the prompt rows `prompts` (their indexes, in order), the one whose turn is
 * being read at `line` down the list, where a row brought to the top lands,
 * once that prompt has gone wholly behind the bar, which reaches `under`: null
 * while it still shows, or before the first prompt. A prompt brought to the top
 * is its own turn's, so going back to the pinned one never pins the one before.
 */
export function pinnedPrompt(
  prompts: readonly number[],
  rows: readonly ({ start: number; end: number } | undefined)[],
  under: number,
  line: number,
): number | null {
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
  if (found < 0) return null;
  const at = prompts[found];
  const end = rows[at]?.end;
  return end !== undefined && end <= under ? at : null;
}

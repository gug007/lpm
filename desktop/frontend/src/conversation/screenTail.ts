// What a waiting agent's terminal ends with, for a question that can't be read
// as a choice: its last rows that hold words, without the rules and box sides
// drawn around them. The twin of src-tauri/src/agent_screen_tail.rs, which
// reads it for the phone: keep the two in step.

const MAX_ROWS = 8;
const DRAWN = /^[\s─━═╌╍┄┅┈┉│┃║╭╮╰╯┌┐└┘├┤┬┴┼▔▁]*$/;
const SIDES = /^\s*[│┃║]\s?|\s?[│┃║]\s*$/g;
/** What the agents draw their input box between. */
export const RULE = /^\s*[─━]{20,}\s*$/;
const INPUT = /^\s*[❯›>](\s|$)/;

// OpenCode asks beside a thick bar at the bottom of its screen, over a key hint
// its input box doesn't have, and on a wide one its sidebar shares the rows.
const BAR = /^\s*┃/;
const ASK_HINT = /△|⇆|[↑↓].*select|esc dismiss/;
const BESIDE = /(┃(?=\s{24})|[^\s┃](?=\s{6}))\s+\S.*$/;

function barredAsk(rows: string[]): string[] | null {
  const end = rows.findLastIndex((row) => BAR.test(row)) + 1;
  let start = end;
  while (start > 0 && BAR.test(rows[start - 1])) start--;
  const block = rows.slice(start, end);
  return block.some((row) => ASK_HINT.test(row)) ? block.map((row) => row.replace(BESIDE, "$1")) : null;
}

/** Whether OpenCode asks something on the rows of its screen. */
export const openCodeAsks = (rows: string[]) => barredAsk(rows) !== null;

export function screenTail(all: string[]): string[] {
  const rows = barredAsk(all) ?? all;
  // The agent's own input box, between two rules: nothing on screen asks.
  const rules = rows.flatMap((row, i) => (RULE.test(row) ? [i] : []));
  if (rules.length >= 2 && INPUT.test(rows[rules[rules.length - 2] + 1] ?? "")) return [];
  const kept = rows
    .map((row) => row.replace(SIDES, "").trimEnd())
    .filter((row) => !DRAWN.test(row))
    .slice(-MAX_ROWS);
  const indent = Math.min(...kept.map((row) => row.length - row.trimStart().length));
  return kept.map((row) => row.slice(indent));
}

export const sameTail = (a: string[], b: string[]) => a.length === b.length && a.every((row, i) => row === b[i]);

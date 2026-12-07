// What a waiting agent's terminal ends with, for a question that can't be read
// as a choice: its last rows that hold words, without the rules and box sides
// drawn around them. The twin of src-tauri/src/agent_screen_tail.rs, which
// reads it for the phone: keep the two in step.

const MAX_ROWS = 8;
const DRAWN = /^[\s─━═╌╍┄┅┈┉│┃║╭╮╰╯┌┐└┘├┤┬┴┼▔▁]*$/;
const SIDES = /^\s*[│┃║]\s?|\s?[│┃║]\s*$/g;
const RULE = /^\s*[─━]{20,}\s*$/;
const INPUT = /^\s*[❯›>](\s|$)/;

export function screenTail(rows: string[]): string[] {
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

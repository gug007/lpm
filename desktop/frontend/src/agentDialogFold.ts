// Claude Code shortens a dialog taller than the screen. It folds the top away, its rule
// and tabs first, and says so in a row over the hint: "↑ 6 more lines". It leaves answers
// out too, said in that row ("↑ 1 more line · +2 more options") or in the list, where the
// missing ones go ("↓ 3 more"), and draws an arrow in the marker's place on the answer they
// come before or after.

import { isBlank, SOLID_RULE } from "./agentDialogBody";
import { aboveDraft } from "./agentDialogDraft";

/** What a screen has no room for: `folded` rows of a dialog's top, and `unlisted` answers. */
export interface Lacks {
  folded: number;
  unlisted: number;
}

// It also says that the answer in your own words is ticked, and is cut short in a narrow
// pane: "↑ 2 more lines · +2 more options · Option 5 selected".
const FOLD =
  /^\s*(?:↑ (\d+) more lines?|\+(\d+) more options?|Option \d+ selected)(?: · \+(\d+) more(?: options?| ?[a-z]*…))?(?: · Option \d+ selected| ?·? ?[^·]*…)?\s*$/;
// Over a message box that holds text it folds the end away instead: "↓ 5 more lines".
const CUT_BELOW = /^\s*↓ (\d+) more lines?\s*$/;
const MORE_ANSWERS = /^\s*[↑↓] (\d+) more\s*$/;
const NUMBERED = /^\s*(?:\S\s+)?\d{1,2}\.\s/;
const MORE_PAST = /^( {0,3})[↑↓](?=\s+\d{1,2}\.\s)/;
// The row sits right over the hint, which wraps in a narrow pane.
const MAX_HINT_ROWS = 4;
// Claude doesn't say how tall the answers it left out are: enough for one with a long
// description, as a terminal no one sees may be taller than it needs.
const ANSWER_ROWS = 12;

// What the hint of an "Ask" question says, which drops its first parts where they
// don't fit.
const ASK_HINT = /^(?:↑\/↓ to navigate · |(?:←\/→ to switch|space to toggle|enter to (?:select|submit)) · .*esc to cancel$)/;
// On the answer in your own words of a pick-many question, and on its Submit: other
// dialogs say it too.
const BOXED_HINT = /^enter to confirm · .*esc to cancel$/;
const MAX_HINT_LINES = 3;

/** Whether a dialog whose tabs are folded away is one of the "Ask" questions, by the
 *  hint at its end, which wraps in a narrow pane. `boxed`: its answers have boxes. */
export function asksUnderHint(lines: string[], boxed: boolean): boolean {
  const said = lines.map((line) => line.trim()).filter(Boolean);
  return Array.from({ length: MAX_HINT_LINES }, (_, i) => said.slice(-1 - i).join(" ")).some(
    (hint) => ASK_HINT.test(hint) || (boxed && BOXED_HINT.test(hint)),
  );
}

/** `lines` with the row that says what is folded away blanked out, and what it says. */
export function cutFold(lines: string[]): Lacks & { rows: string[] } {
  let seen = 0;
  for (let i = lines.length - 1; i >= 0 && seen < MAX_HINT_ROWS; i--) {
    const m = FOLD.exec(lines[i]);
    if (m) return { rows: lines.map((line, at) => (at === i ? "" : line)), folded: Number(m[1] ?? 0), unlisted: Number(m[2] ?? m[3] ?? 0) };
    if (!isBlank(lines[i])) seen++;
  }
  return { rows: lines, folded: 0, unlisted: 0 };
}

/** `lines` without what says that answers are missing from the dialog at their end, and
 *  how many the list itself says are. */
export function cutUnlisted(lines: string[]): { rows: string[]; unlisted: number } {
  const top = lines.findLastIndex((line) => SOLID_RULE.test(line));
  let unlisted = 0;
  const rows = lines.flatMap((line, i) => {
    if (i <= top) return [line];
    const more = MORE_ANSWERS.exec(line);
    if (!more) return [line.replace(MORE_PAST, "$1 ")];
    unlisted += Number(more[1]);
    return [];
  });
  return { rows, unlisted };
}

const indent = (line: string) => line.search(/\S/);

/** Whether the numbered answers of a dialog go on where row `i` says there are more: a
 *  settings panel's list, or a form's, scrolls however tall the screen is. */
function inAnswers(lines: string[], i: number): boolean {
  const by = lines[i].includes("↑") ? lines[i + 1] : lines.findLast((line, at) => at < i && !isBlank(line) && indent(line) <= indent(lines[i]));
  return NUMBERED.test(by ?? "");
}

/** How many rows taller a screen ending in `lines` has to be to hold the dialog whole:
 *  0 when it does. */
export function lackingRows(lines: string[]): number {
  const held = aboveDraft(lines);
  const below = CUT_BELOW.exec(held?.findLast((line) => !isBlank(line)) ?? "");
  const { rows, folded, unlisted } = cutFold(held ?? lines);
  const top = rows.findLastIndex((line) => SOLID_RULE.test(line));
  let answers = unlisted;
  rows.forEach((line, i) => {
    const more = i > top ? MORE_ANSWERS.exec(line) : null;
    if (more && inAnswers(rows, i)) answers += Number(more[1]);
  });
  return folded + Number(below?.[1] ?? 0) + answers * ANSWER_ROWS;
}

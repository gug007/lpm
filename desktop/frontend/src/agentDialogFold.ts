// Claude Code folds the top of a dialog taller than the screen away, its rule and
// tabs first, and says so in a row over the hint: "↑ 6 more lines".

import { isBlank } from "./agentDialogBody";

const FOLD = /^\s*↑ (\d+) more lines?\s*$/;
// The row sits right over the hint, which wraps in a narrow pane.
const MAX_HINT_ROWS = 4;

/** `lines` without the row that says how much of the dialog is folded away, and
 *  how many rows it is: 0 for a dialog drawn whole. */
export function cutFold(lines: string[]): { rows: string[]; folded: number } {
  let seen = 0;
  for (let i = lines.length - 1; i >= 0 && seen < MAX_HINT_ROWS; i--) {
    const m = FOLD.exec(lines[i]);
    if (m) return { rows: lines.filter((_, at) => at !== i), folded: Number(m[1]) };
    if (!isBlank(lines[i])) seen++;
  }
  return { rows: lines, folded: 0 };
}

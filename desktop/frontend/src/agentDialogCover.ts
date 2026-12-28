// What a person leaves open in Claude Code's terminal hides what it asks: the detailed
// view, which says "dialog waiting" at most, a panel of its own, such as its settings
// or tasks, or unsent text, over which Claude only says that there is a question.

import { isBlank, PANEL_EDGE } from "./agentDialogBody";
import { PUT_AWAY, saidOverBox } from "./agentDialogDraft";
import { ESC } from "./agentDialogForm";

// It is cut short in a narrow pane: "dialog waiting · Showing detail…".
const DETAILED_VIEW = /^\s*(?:dialog waiting · )?Showing detail/;
export const LEAVE_VIEW = "\x0f";

const HELD = /^Claude has a question for you\b/;
const WHOLE_HELD = /^Claude has a question for you\. It shows once you send or clear what you['’]re typing\.$/;

const CLOSES = /\besc to (?:close|go back)$/;
// These say "esc to cancel", as a question does, which Esc turns down.
const CANCELLED_PANEL = /^\s*(?:Select model|Theme|Export conversation|Rewind)\s*$/;
const CANCELS = /\besc to cancel$/;
const MAX_HINT_ROWS = 3;

/** The key that takes away what hides Claude's question on the screen of `rows`, or null
 *  when it isn't sure: Esc on the question itself would turn it down. What it uncovers
 *  may be covered again, as a panel's inner page is by the panel. */
export function coverKey(rows: string[]): string | null {
  const last = rows.findLast((row) => !isBlank(row));
  if (last === undefined) return null;
  if (DETAILED_VIEW.test(last)) return LEAVE_VIEW;
  return holdsQuestion(rows) ? PUT_AWAY : closesPanel(rows) ? ESC : null;
}

/** Whether Claude waits for the text in its message box to go. Not when it has put a text
 *  away already: it keeps one, and the first would be lost. */
function holdsQuestion(rows: string[]): boolean {
  const from = rows.findLastIndex((row) => HELD.test(row));
  const over = from < 0 ? null : saidOverBox(rows, from);
  if (!over || over.stashed || !over.box.slice(1).trim()) return false;
  return WHOLE_HELD.test(over.said.map((row) => row.trim()).join(" "));
}

function closesPanel(rows: string[]): boolean {
  const edge = rows.findLastIndex((row) => PANEL_EDGE.test(row));
  if (edge < 0) return false;
  const panel = rows.slice(edge + 1).filter((row) => !isBlank(row));
  const hint = panel.slice(-MAX_HINT_ROWS).map((row) => row.trim()).join(" ");
  return CLOSES.test(hint) || (CANCELS.test(hint) && CANCELLED_PANEL.test(panel[0]));
}

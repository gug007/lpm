import type { AgentDialog } from "./agentDialog";
import { arrowRows } from "./agentDialogInput";
import { stillAnswers } from "./agentDialogTicks";

const LOOK_MS = 30;
// A key that moves nothing, at the end of a list that doesn't start over.
const STAYS_MS = 1000;
// After another question comes up, for the keys pressed since to move in it.
const STEPS_MS = 200;
const GIVE_UP_MS = 2500;

interface Moves {
  /** The screen before the first of them. */
  from: AgentDialog;
  /** How many rows down, or up when negative. */
  by: number;
  /** The row they end on, where that's known: on Claude's own questions. */
  to: number | null;
  /** Whether one went to another of a form's questions. */
  tabbed: boolean;
  at: number;
}

const moves = new Map<string, Moves>();

function pending(terminalId: string): Moves | undefined {
  const last = moves.get(terminalId);
  if (!last || Date.now() - last.at < GIVE_UP_MS) return last;
  moves.delete(terminalId);
  return undefined;
}

const highlight = (dialog: AgentDialog) => arrowRows(dialog).findIndex((option) => option.selected);

function landed({ from, by, to, tabbed, at }: Moves, now: AgentDialog): boolean {
  const since = Date.now() - at;
  if (!stillAnswers(now, from)) return since >= STEPS_MS;
  if (tabbed) return since >= STAYS_MS;
  const start = highlight(from);
  const on = highlight(now);
  if (start < 0) return on >= 0 || since >= STAYS_MS;
  if (on === to) return true;
  if (to !== null && since < STAYS_MS) return false;
  const rows = arrowRows(from).length;
  const end = start + by;
  if (on === ((end % rows) + rows) % rows) return true;
  return since >= STAYS_MS && on === Math.max(0, Math.min(rows - 1, end));
}

/** The row `by` rows from `at` on Claude's own question, null on any other dialog:
 *  ↑ on its first answer goes to the box for one's own words, over Submit where
 *  several can be picked, and ↓ on its last row stays. */
function rowFrom(dialog: AgentDialog, at: number, by: number): number | null {
  const rows = arrowRows(dialog);
  const box = dialog.submit ? rows.indexOf(dialog.submit) - 1 : rows.length - 1;
  if (at < 0 || !rows[box]?.input || rows[box].approves) return null;
  let row = at;
  for (let i = 0; i < Math.abs(by); i++) {
    if (by > 0) row = Math.min(row + 1, rows.length - 1);
    else row = row ? row - 1 : box;
  }
  return row;
}

/** The arrow keys or a form's tabs moved `by` rows, or to another question
 *  (`tabbed`), on `now`, which may not have drawn the moves before yet. */
export function noteMove(terminalId: string, now: AgentDialog, by: number, tabbed = false): void {
  const last = pending(terminalId);
  const going = last && !landed(last, now) ? last : { from: now, by: 0, to: null, tabbed: false };
  moves.set(terminalId, {
    from: going.from,
    by: going.by + by,
    to: rowFrom(going.from, going.to ?? highlight(going.from), by),
    tabbed: going.tabbed || tabbed,
    at: Date.now(),
  });
}

/** Whether keys that move the highlight went out that the screen may not show yet. */
export const isMoving = (terminalId: string): boolean => !!pending(terminalId);

/** Waits for the screen (`read`) to show the highlight where those keys put it, as
 *  an answer worked out before goes to the row it left; false if it never does. */
export async function movesLand(terminalId: string, read: () => AgentDialog | null): Promise<boolean> {
  for (;;) {
    const last = moves.get(terminalId);
    if (!last) return true;
    const now = read();
    const done = !now || landed(last, now);
    if (done || Date.now() - last.at >= GIVE_UP_MS) {
      moves.delete(terminalId);
      return done;
    }
    await new Promise((resolve) => setTimeout(resolve, LOOK_MS));
  }
}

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

function landed({ from, by, tabbed, at }: Moves, now: AgentDialog): boolean {
  const since = Date.now() - at;
  if (!stillAnswers(now, from)) return since >= STEPS_MS;
  if (tabbed) return since >= STAYS_MS;
  const start = highlight(from);
  const on = highlight(now);
  const rows = arrowRows(from).length;
  if (start < 0) return on >= 0 || since >= STAYS_MS;
  const to = start + by;
  if (on === ((to % rows) + rows) % rows) return true;
  return since >= STAYS_MS && on === Math.max(0, Math.min(rows - 1, to));
}

/** The arrow keys or a form's tabs moved `by` rows, or to another question
 *  (`tabbed`), on `now`, which may not have drawn the moves before yet. */
export function noteMove(terminalId: string, now: AgentDialog, by: number, tabbed = false): void {
  const last = pending(terminalId);
  const going = last && !landed(last, now) ? last : { from: now, by: 0, tabbed: false };
  moves.set(terminalId, {
    from: going.from,
    by: going.by + by,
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

import { TerminalControlOwner } from "../../../bridge/commands";
import { REALM, type MirrorSize } from "../../mirror";
import type { ControlOwner } from "../../store/terminalControl";

const COLS = 80;
const ROWS = 45;
// A longer dialog than this is left cut, and its card says so.
const MAX_ROWS = 300;

/** The size a tab's terminal takes while its chat covers it, or null when it's
 *  big enough: with `folded` rows of a dialog's top cut off, tall enough for
 *  those too. Nothing fits a terminal no one sees, so one opened in chat view
 *  would stay at the 24 rows its PTY starts with, which a longer question
 *  overflows, and the chat reads questions off that screen. */
export function coveredSize({ cols, rows }: MirrorSize, folded = 0): MirrorSize | null {
  const whole = folded > 0 ? Math.min(rows + folded + 1, MAX_ROWS) : 0;
  const size = { cols: Math.max(cols, COLS), rows: Math.max(rows, ROWS, whole) };
  return size.cols === cols && size.rows === rows ? null : size;
}

/** Whether another window, a phone or another computer is showing the terminal,
 *  and so sizes it. */
export async function shownElsewhere(terminalId: string): Promise<boolean> {
  const owner: ControlOwner | null = await TerminalControlOwner(terminalId);
  return !!owner && (owner.kind !== REALM.kind || owner.id !== REALM.id);
}

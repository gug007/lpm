import { TerminalControlOwner } from "../../../bridge/commands";
import { REALM, type MirrorSize } from "../../mirror";
import type { ControlOwner } from "../../store/terminalControl";

const COLS = 80;
const ROWS = 45;

/** The size a tab's terminal takes while its chat covers it, or null when it's
 *  big enough. Nothing fits a terminal no one sees, so one opened in chat view
 *  would stay at the 24 rows its PTY starts with, which a longer question
 *  overflows, and the chat reads questions off that screen. */
export function coveredSize({ cols, rows }: MirrorSize): MirrorSize | null {
  if (cols >= COLS && rows >= ROWS) return null;
  return { cols: Math.max(cols, COLS), rows: Math.max(rows, ROWS) };
}

/** Whether another window, a phone or another computer is showing the terminal,
 *  and so sizes it. */
export async function shownElsewhere(terminalId: string): Promise<boolean> {
  const owner: ControlOwner | null = await TerminalControlOwner(terminalId);
  return !!owner && (owner.kind !== REALM.kind || owner.id !== REALM.id);
}

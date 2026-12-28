import { interactiveSessions } from "../InteractivePane";
import { coveredSize, shownElsewhere } from "./coveredSize";

/** Claude folds the top of a dialog its terminal is too short for, and leaves
 *  answers out. Where no one sees that terminal, as under a tab's chat, it takes the
 *  `lacks` rows too (agentDialogFold.ts), and Claude draws the dialog whole. Whether
 *  it grew, for this card or another. */
export async function unfoldDialog(terminalId: string, lacks: number): Promise<boolean> {
  const session = interactiveSessions.get(terminalId);
  if (!session || session.sessionDead || session.presenting) return false;
  // Worked out before the wait: another card may ask for the same meanwhile.
  const size = coveredSize(session.term, lacks);
  if (!size || (await shownElsewhere(terminalId).catch(() => true))) return false;
  if (session.sessionDead || session.presenting) return false;
  if (session.term.rows < size.rows) session.resizeCovered?.(size);
  return true;
}

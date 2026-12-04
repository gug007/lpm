import type { Terminal } from "@xterm/xterm";
import { parseAgentDialog, type AgentDialog } from "../../agentDialog";
import { FORM_TABS, withCurrentTab } from "../../agentDialogForm";
import { bufferLines } from "./consoleActions";

/** The text of the cells drawn on a coloured background in a form's tabs row:
 *  the tab of the question on screen. */
function litTab(term: Terminal, top: number): string {
  const buf = term.buffer.active;
  const cell = buf.getNullCell();
  for (let y = top + term.rows - 1; y >= top; y--) {
    const line = buf.getLine(y);
    if (!line || !FORM_TABS.test(line.translateToString(true))) continue;
    let lit = "";
    for (let x = 0; x < line.length; x++) {
      line.getCell(x, cell);
      if (cell.getWidth() && (!cell.isBgDefault() || cell.isInverse())) lit += cell.getChars() || " ";
    }
    return lit;
  }
  return "";
}

/** The dialog on a terminal's screen right now, or null when it shows none. */
export function screenDialog(term: Terminal): AgentDialog | null {
  const top = term.buffer.active.baseY;
  const dialog = parseAgentDialog(bufferLines(term, top, top + term.rows), term.cols);
  if (!dialog?.tabs || dialog.tabs.some((tab) => tab.current)) return dialog;
  return { ...dialog, tabs: withCurrentTab(dialog.tabs, litTab(term, top)) };
}

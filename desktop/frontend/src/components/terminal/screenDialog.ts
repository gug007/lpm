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

/** The text of the rows on screen that begin faint. */
function faintRows(term: Terminal, top: number): Set<string> {
  const buf = term.buffer.active;
  const cell = buf.getNullCell();
  const faint = new Set<string>();
  for (let y = top; y < top + term.rows; y++) {
    const line = buf.getLine(y);
    const text = line?.translateToString(true) ?? "";
    const x = text.search(/\S/);
    if (x >= 0 && line?.getCell(x, cell)?.isDim()) faint.add(text.trim());
  }
  return faint;
}

/** The dialog on a terminal's screen right now, or null when it shows none. */
export function screenDialog(term: Terminal): AgentDialog | null {
  const top = term.buffer.active.baseY;
  let faint: Set<string> | undefined;
  const isFaint = (line: string) => (faint ??= faintRows(term, top)).has(line.trim());
  const dialog = parseAgentDialog(bufferLines(term, top, top + term.rows), term.cols, isFaint);
  if (!dialog?.tabs || dialog.tabs.some((tab) => tab.current)) return dialog;
  return { ...dialog, tabs: withCurrentTab(dialog.tabs, litTab(term, top)) };
}

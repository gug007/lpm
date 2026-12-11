import type { IBufferCell, Terminal } from "@xterm/xterm";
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

// How far a theme's red stands out from its green and blue.
const RED_LEAD = 60;

/** What color `n` of the 256 is, past the 16 a theme sets. */
function paletteRgb(n: number): number[] {
  if (n > 231) return [0, 0, 0];
  return [36, 6, 1].map((unit) => Math.floor((n - 16) / unit) % 6).map((level) => (level ? level * 40 + 55 : 0));
}

/** Whether a cell is drawn in the red an agent says what's wrong in, whichever
 *  its theme's is. */
function isRed(cell: IBufferCell): boolean {
  const color = cell.getFgColor();
  if (cell.isFgPalette() && color < 16) return color === 1 || color === 9;
  if (cell.isFgDefault()) return false;
  const [r, g, b] = cell.isFgPalette() ? paletteRgb(color) : [color >> 16, (color >> 8) & 255, color & 255];
  return r > g + RED_LEAD && r > b + RED_LEAD;
}

/** The text of the rows on screen that begin red. */
function redRows(term: Terminal, top: number): Set<string> {
  const buf = term.buffer.active;
  const cell = buf.getNullCell();
  const red = new Set<string>();
  for (let y = top; y < top + term.rows; y++) {
    const line = buf.getLine(y);
    const text = line?.translateToString(true) ?? "";
    const x = text.search(/\S/);
    const first = x >= 0 ? line?.getCell(x, cell) : undefined;
    if (first && isRed(first)) red.add(text.trim());
  }
  return red;
}

/** The dialog on a terminal's screen right now, or null when it shows none. */
export function screenDialog(term: Terminal): AgentDialog | null {
  const top = term.buffer.active.baseY;
  let red: Set<string> | undefined;
  const isWrong = (line: string) => (red ??= redRows(term, top)).has(line.trim());
  const dialog = parseAgentDialog(bufferLines(term, top, top + term.rows), term.cols, isWrong);
  if (!dialog?.tabs || dialog.tabs.some((tab) => tab.current)) return dialog;
  return { ...dialog, tabs: withCurrentTab(dialog.tabs, litTab(term, top)) };
}

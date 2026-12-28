import type { IBufferCell, Terminal } from "@xterm/xterm";
import { parseAgentDialog, type AgentDialog } from "../../agentDialog";
import { FORM_TABS, withCurrentTab, wrappedTabs } from "../../agentDialogForm";
import { screenLines } from "./consoleActions";
import { rowInk } from "./rowInk";
import { ownCols } from "./sidePanel";

/** The text of the cells drawn on a coloured background in a form's tabs row
 *  and the rows it wrapped onto, the tab of the question on screen, and the
 *  text before them. */
function litTab(term: Terminal, top: number, cols: number): { lit: string; before: string } {
  const buf = term.buffer.active;
  const rows = Array.from({ length: term.rows }, (_, y) => buf.getLine(top + y)?.translateToString(true, 0, cols) ?? "");
  const tabs = rows.findLastIndex((row) => FORM_TABS.test(row));
  let lit = "";
  let before = "";
  if (tabs < 0) return { lit, before };
  const cell = buf.getNullCell();
  const end = tabs + wrappedTabs(rows, tabs);
  for (let y = tabs; y <= end; y++) {
    const line = buf.getLine(top + y);
    for (let x = 0; line && x < cols; x++) {
      line.getCell(x, cell);
      if (!cell.getWidth()) continue;
      if (!cell.isBgDefault() || cell.isInverse()) lit += cell.getChars() || " ";
      else if (!lit) before += cell.getChars() || " ";
    }
  }
  return { lit, before };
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
function redRows(term: Terminal, top: number, cols: number): Set<string> {
  const buf = term.buffer.active;
  const cell = buf.getNullCell();
  const red = new Set<string>();
  for (let y = top; y < top + term.rows; y++) {
    const line = buf.getLine(y);
    const text = line?.translateToString(true, 0, cols) ?? "";
    const x = text.search(/\S/);
    const first = x >= 0 ? line?.getCell(x, cell) : undefined;
    if (first && isRed(first)) red.add(text.trim());
  }
  return red;
}

/** The dialog on a terminal's screen right now, or null when it shows none. */
export function screenDialog(term: Terminal): AgentDialog | null {
  const top = term.buffer.active.baseY;
  const cols = ownCols(term);
  let red: Set<string> | undefined;
  const isWrong = (line: string) => (red ??= redRows(term, top, cols)).has(line.trim());
  const dialog = parseAgentDialog(screenLines(term, cols), cols, isWrong, rowInk(term, cols));
  if (!dialog?.tabs || dialog.tabs.some((tab) => tab.current)) return dialog;
  const { lit, before } = litTab(term, top, cols);
  return { ...dialog, tabs: withCurrentTab(dialog.tabs, lit, before) };
}

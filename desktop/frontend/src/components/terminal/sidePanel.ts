import type { Terminal } from "@xterm/xterm";

// In a wide terminal Claude Code lists the files a session changed in a panel
// beside what it says. The panel's edge runs down the whole screen while Claude
// asks something, and down to its input box while it doesn't.
const EDGE = "│";
// A narrower terminal has no room for the panel.
const PANEL_COLS = 100;
const MIN_COLS = 40;

/** How many columns are the agent's own: those left of a panel beside them. */
export function ownCols(term: Terminal): number {
  const buf = term.buffer.active;
  if (term.cols < PANEL_COLS || !buf.getLine(buf.baseY)?.translateToString().includes(EDGE)) return term.cols;
  const cell = buf.getNullCell();
  const isEdge = (y: number, x: number) => buf.getLine(buf.baseY + y)?.getCell(x, cell)?.getChars() === EDGE;
  for (let x = MIN_COLS; x < term.cols; x++) {
    let y = 0;
    while (y < term.rows && isEdge(y, x)) y++;
    if (y === term.rows) return x;
  }
  return term.cols;
}

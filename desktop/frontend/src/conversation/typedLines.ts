import type { Terminal } from "@xterm/xterm";
import { bufferLines } from "../components/terminal/consoleActions";

// Rows `from` to `to` of the buffer as `bufferLines` reads them, with what is
// drawn faint left blank: the suggestion Claude Code shows in its empty input
// box ("Try …", the next prompt it guesses) isn't text anyone typed there, nor is
// its first letter where Claude draws its cursor on it.
export function typedLines(term: Terminal, from: number, to: number): string[] {
  const cell = term.buffer.active.getNullCell();
  return bufferLines(term, from, to, (line) => {
    let text = "";
    const faint = (x: number) => {
      const at = line.getCell(x, cell);
      return !!at?.isDim() && at.getChars().trim() !== "";
    };
    for (let x = 0; x < line.length; x++) {
      const cursorOnFaint = !!line.getCell(x, cell)?.isInverse() && faint(x + 1);
      const at = line.getCell(x, cell);
      if (!at?.getWidth()) continue;
      text += at.isDim() || cursorOnFaint ? " ".repeat(at.getWidth()) : at.getChars() || " ";
    }
    return text.trimEnd();
  });
}

/** The same for the rows on screen. */
export function typedScreenRows(term: Terminal): string[] {
  const top = term.buffer.active.baseY;
  return typedLines(term, top, top + term.rows);
}

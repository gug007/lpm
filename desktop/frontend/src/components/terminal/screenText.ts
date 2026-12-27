import type { IBuffer, IBufferLine, Terminal } from "@xterm/xterm";
import { bufferLines } from "./consoleActions";

/** The plain text of a terminal's screen and the `scrollback` lines above it,
 *  then the alternate screen while an app has one up. Read from the cells:
 *  serialized output draws blank colored cells as erase and cursor-move codes,
 *  which no amount of stripping turns back into the blanks they were. */
export function screenText(term: Terminal, scrollback: number): string {
  const text = lastRows(term, term.buffer.normal, term.rows + Math.max(0, scrollback));
  if (term.buffer.active.type !== "alternate") return text;
  return `${text}\n${lastRows(term, term.buffer.alternate, term.buffer.alternate.length)}`;
}

/** The plain text of the rows from `from` up to `to` of a terminal's own buffer. */
export function rowsBetween(term: Terminal, from: number, to: number): string {
  return rowsText(term, term.buffer.normal, Math.max(0, from), to);
}

function lastRows(term: Terminal, buffer: IBuffer, count: number): string {
  return rowsText(term, buffer, Math.max(0, buffer.length - count), buffer.length);
}

function rowsText(term: Terminal, buffer: IBuffer, from: number, to: number): string {
  // A row that runs on into the next keeps its edge blanks: they sit mid-line
  // once the two are joined. The one exception is the empty last cell a wide
  // character leaves when it doesn't fit and wraps whole.
  const read = (line: IBufferLine, y: number) => {
    const next = buffer.getLine(y + 1);
    if (!next?.isWrapped) return line.translateToString(true);
    const end = line.length - 1;
    const wideCarried = next.getCell(0)?.getWidth() === 2 && line.getCell(end)?.getChars() === "";
    return line.translateToString(false, 0, wideCarried ? end : undefined);
  };
  return bufferLines(term, from, to, read, buffer).join("\n");
}

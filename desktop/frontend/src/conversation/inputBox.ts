import type { Terminal } from "@xterm/xterm";
import { inputBoxRow } from "./rewindScreen";
import { typedLines } from "./typedLines";

/** The first row of what's typed in Claude's input box, "" when it's empty and
 *  null when no box is up. Read off a terminal of any window. */
export function typedInBox(term: Terminal): string | null {
  const top = term.buffer.active.baseY;
  const row = inputBoxRow(typedLines(term, top, top + term.rows));
  return row === null ? null : row.slice(1).trim();
}

import type { IBufferCell, Terminal } from "@xterm/xterm";
import type { Ink } from "../../agentDialogWrap";

const MARKERS = /[❯›>▶↑↓]/g;
// The highlight's marker is on a row or not, or an arrow where answers are left out.
// The answer's own arrows go too: with the marker off, one of them would be the first.
const unmarked = (row: string) => row.replace(MARKERS, " ").trimEnd();

/** What the characters of the rows on screen are drawn in, by a row's text: none for a
 *  row that isn't there, or is twice and not drawn alike. */
export function rowInk(term: Terminal, cols: number): Ink {
  const buf = term.buffer.active;
  const cell = buf.getNullCell();
  const drawn = (at: IBufferCell) => `${at.getFgColorMode()}/${at.getFgColor()}/${at.isDim()}`;
  const inkAt = (y: number, at?: number): string | undefined => {
    const line = buf.getLine(buf.baseY + y);
    let last: string | undefined;
    let length = 0;
    for (let x = 0; line && x < cols; x++) {
      const shown = line.getCell(x, cell);
      if (!shown?.getWidth()) continue;
      const chars = shown.getChars() || " ";
      if (at !== undefined && length + chars.length > at) return drawn(shown);
      if (chars.trim()) last = drawn(shown);
      length += chars.length;
    }
    return at === undefined ? last : undefined;
  };
  let rows: Map<string, number[]> | undefined;
  const read = () => {
    const found = new Map<string, number[]>();
    for (let y = 0; y < term.rows; y++) {
      const text = unmarked(buf.getLine(buf.baseY + y)?.translateToString(true, 0, cols) ?? "");
      if (text) found.set(text, [...(found.get(text) ?? []), y]);
    }
    return found;
  };
  return (row, at) => {
    const [first, ...others] = ((rows ??= read()).get(unmarked(row)) ?? []).map((y) => inkAt(y, at));
    return others.every((ink) => ink === first) ? first : undefined;
  };
}

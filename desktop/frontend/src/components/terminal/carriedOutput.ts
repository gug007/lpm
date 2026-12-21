import type { Terminal } from "@xterm/xterm";
import type { SerializeAddon } from "@xterm/addon-serialize";

// What a dropped SSH terminal had on screen, for the terminal that takes over its
// tab: the replacement is a new pty with a new id, so it starts on a blank screen.

interface CarriedOutput {
  data: string;
  cols: number;
  rows: number;
}

const carried = new Map<string, CarriedOutput>();

export function carryOutput(
  toId: string,
  from: { term: Terminal; serialize: SerializeAddon | null },
): void {
  const data = from.serialize?.serialize({ excludeModes: true, excludeAltBuffer: true });
  if (!data) return;
  const midLine = from.term.buffer.normal.cursorX > 0;
  carried.set(toId, {
    data: `${data}\x1b[0m${midLine ? "\r\n" : ""}`,
    cols: from.term.cols,
    rows: from.term.rows,
  });
}

/** At the size it was drawn at, so its wrapped lines rewrap once the pane is fitted. */
export function restoreCarriedOutput(id: string, term: Terminal): void {
  const kept = carried.get(id);
  if (!kept) return;
  carried.delete(id);
  term.resize(kept.cols, kept.rows);
  term.write(kept.data);
}

export function discardCarriedOutput(id: string): void {
  carried.delete(id);
}

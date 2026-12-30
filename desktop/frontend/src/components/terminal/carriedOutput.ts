import type { Terminal } from "@xterm/xterm";
import type { SerializeAddon } from "@xterm/addon-serialize";
import { unserializedModes } from "./unserializedModes";

// What a terminal had on screen, for the blank screen that takes over from it: a
// dropped SSH terminal's replacement, a new pty with a new id, or the tab a quick
// terminal is kept as, in another window.

export interface CarriedOutput {
  data: string;
  cols: number;
  rows: number;
}

const carried = new Map<string, CarriedOutput>();

interface Screen {
  term: Terminal;
  serialize: SerializeAddon | null;
}

export function carryOutput(toId: string, from: Screen): void {
  const data = from.serialize?.serialize({ excludeModes: true, excludeAltBuffer: true });
  if (!data) return;
  const midLine = from.term.buffer.normal.cursorX > 0;
  carried.set(toId, {
    data: `${data}\x1b[0m${midLine ? "\r\n" : ""}`,
    cols: from.term.cols,
    rows: from.term.rows,
  });
}

/** The screen of a terminal that goes on running, modes and cursor included. */
export function outputOf({ term, serialize }: Screen): CarriedOutput | undefined {
  const data = serialize && serialize.serialize() + unserializedModes(term);
  return data ? { data, cols: term.cols, rows: term.rows } : undefined;
}

export function takeOutput(id: string, output: CarriedOutput): void {
  carried.set(id, output);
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

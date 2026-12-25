import { isPeerMarked } from "./markers";

const STOP_KEYS = new Set(["\x1b", "\x1b[27u", "\x03", "\x1b[99;5u"]);

// A stop key typed to an agent on a paired computer is said from here, as the
// backend only sees the keys of its own terminals. Loaded when it happens: every
// key of every terminal passes this.
export function notePeerStopKey(terminalId: string, data: string): void {
  if (!STOP_KEYS.has(data) || !isPeerMarked(terminalId)) return;
  void import("../stopKeyEvent").then(({ emitStopKey }) => emitStopKey(terminalId));
}

// Who wants to know when a terminal has drawn something new, so a reader of its
// screen looks again then, and never while nothing happens.

const readers = new Map<string, Set<() => void>>();

/** Calls `onDrawn` after each time `terminalId` draws, whether or not this
 *  window has its session yet. */
export function subscribePaneOutput(terminalId: string, onDrawn: () => void): () => void {
  const set = readers.get(terminalId) ?? new Set();
  readers.set(terminalId, set.add(onDrawn));
  return () => {
    set.delete(onDrawn);
    if (!set.size && readers.get(terminalId) === set) readers.delete(terminalId);
  };
}

export function notifyPaneOutput(terminalId: string) {
  readers.get(terminalId)?.forEach((onDrawn) => onDrawn());
}

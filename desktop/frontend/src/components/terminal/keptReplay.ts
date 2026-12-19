import { ShowTerminal } from "../../../bridge/commands";
import { EventsOnReady } from "../../../bridge/runtime";

/**
 * A terminal taken back from the terminal host opens on a blank screen while
 * its program carries on: its output reaches the windows once a pane asks for
 * it, starting with a replay of what the screen missed. Asking about one already
 * showing only tells lpm a pane hears it, so it stops waiting for acks of what
 * came before. Returns the stop for when the pane goes.
 */
export function replayKeptTerminal(terminalId: string, write: (data: string) => void): () => void {
  let stopped = false;
  let off: (() => void) | null = null;
  EventsOnReady("pty-replay-" + terminalId, write)
    .then((unlisten: () => void) => {
      if (stopped) {
        unlisten();
        return;
      }
      off = unlisten;
      void ShowTerminal(terminalId).catch(() => {});
    })
    .catch(() => {});
  return () => {
    stopped = true;
    off?.();
  };
}

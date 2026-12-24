import { ShowTerminal } from "../../../bridge/commands";
import { EventsOnReady } from "../../../bridge/runtime";

export interface Hearing {
  /** Writes what still waits, for a terminal that ends first. */
  release: () => void;
  stop: () => void;
}

/**
 * Writes a terminal's output onto a new pane. By then it has written before anyone
 * listened: one taken back from the terminal host carries on while its screen is
 * blank, and a new one may have drawn its prompt, or ssh its question, before the
 * tab was there. lpm sends that once told the pane hears the terminal. What arrives
 * until then is the end of it, so it waits, and is written only when nothing is
 * coming. `replay` writes what an earlier screen has already shown.
 */
export function hearTerminal(
  terminalId: string,
  write: (data: string) => void,
  replay: (data: string) => void = write,
): Hearing {
  let waiting: string | null = "";
  let stopped = false;
  let offs: Array<() => void> = [];

  const settle = (missed: string) => {
    if (waiting === null) return;
    const data = missed || waiting;
    waiting = null;
    if (data) write(data);
  };
  const release = () => settle("");
  const receive = (data: string) => {
    if (waiting === null) write(data);
    else waiting += data;
  };

  Promise.all([
    EventsOnReady("pty-output-" + terminalId, receive),
    EventsOnReady("pty-replay-" + terminalId, (data: string) => {
      release();
      replay(data);
    }),
    EventsOnReady("pty-opening-" + terminalId, settle),
  ])
    .then(async (unlisten: Array<() => void>) => {
      if (stopped) {
        unlisten.forEach((off) => off());
        return;
      }
      offs = unlisten;
      const coming = await ShowTerminal(terminalId);
      if (!coming) release();
    })
    .catch(release);

  return {
    release,
    stop: () => {
      stopped = true;
      offs.forEach((off) => off());
    },
  };
}

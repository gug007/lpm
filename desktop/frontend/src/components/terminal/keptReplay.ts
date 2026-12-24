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
 * coming. `replayed`: a screen the terminal's programs were already answered about.
 */
export function hearTerminal(
  terminalId: string,
  write: (data: string, replayed?: boolean) => void,
): Hearing {
  let waiting: string[] | null = [];
  let stopped = false;
  let offs: Array<() => void> = [];

  const settle = (missed: string) => {
    if (waiting === null) return;
    const chunks = missed ? [missed] : waiting;
    waiting = null;
    for (const data of chunks) write(data);
  };
  const release = () => settle("");
  const receive = (data: string) => {
    if (waiting === null) write(data);
    else waiting.push(data);
  };

  Promise.all([
    EventsOnReady("pty-output-" + terminalId, receive),
    EventsOnReady("pty-replay-" + terminalId, (data: string) => {
      release();
      write(data, true);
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

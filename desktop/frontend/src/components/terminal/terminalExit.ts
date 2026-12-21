import { TerminalEnding } from "../../../bridge/commands";
import { EventsOnReady } from "../../../bridge/runtime";

/**
 * Tells how a terminal's program ended, also when it had before anyone listened:
 * one that can't start, or an ssh with no way to its host, is over sooner than the
 * tab is there. `missed` is then what it wrote, which nobody heard either.
 */
export function onTerminalExit(
  terminalId: string,
  onExit: (code: number, missed?: string) => void,
): () => void {
  let stopped = false;
  let told = false;
  let off: (() => void) | null = null;
  const tell = (code: number, missed?: string) => {
    if (stopped || told) return;
    told = true;
    onExit(code, missed);
  };
  EventsOnReady("pty-exit-" + terminalId, (code: number) => tell(code))
    .then(async (unlisten: () => void) => {
      if (stopped) {
        unlisten();
        return;
      }
      off = unlisten;
      const ending = await TerminalEnding(terminalId);
      if (ending) tell(ending.code, ending.output);
    })
    .catch(() => {});
  return () => {
    stopped = true;
    off?.();
  };
}

import { useEffect, useState } from "react";
import { subscribePaneOutput } from "../components/terminal/paneOutput";
import { readHeld, sameHeld, type AgentHeld } from "./agentHeld";
import { screenRows } from "./agentScreen";

// Claude draws its spinner all the time while it waits.
const DRAWN_MS = 500;

/** What holds the tab's Claude up, read while `watching` and again only when its
 *  terminal draws. */
export function useAgentHeld(terminalId: string | undefined, watching: boolean): AgentHeld | null {
  const read = () => (terminalId && watching ? readHeld(screenRows(terminalId)) : null);
  const [held, setHeld] = useState<AgentHeld | null>(read);
  useEffect(() => {
    if (!terminalId || !watching) {
      setHeld(null);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      timer = undefined;
      const next = readHeld(screenRows(terminalId));
      setHeld((was) => (sameHeld(was, next) ? was : next));
    };
    const stop = subscribePaneOutput(terminalId, () => (timer ??= setTimeout(look, DRAWN_MS)));
    look();
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [terminalId, watching]);
  return held;
}

import { useEffect, useState } from "react";
import { interactivePaneOutputAt } from "../components/InteractivePane";
import { readHeld, sameHeld, type AgentHeld } from "./agentHeld";
import { screenRows } from "./agentScreen";

const POLL_MS = 500;

/** What holds the tab's Claude up, read while `watching` and again only when its
 *  terminal has printed since. */
export function useAgentHeld(terminalId: string | undefined, watching: boolean): AgentHeld | null {
  const read = () => (terminalId && watching ? readHeld(screenRows(terminalId)) : null);
  const [held, setHeld] = useState<AgentHeld | null>(read);
  useEffect(() => {
    if (!terminalId || !watching) {
      setHeld(null);
      return;
    }
    let seen = -1;
    const look = () => {
      const at = interactivePaneOutputAt(terminalId);
      if (at === seen) return;
      seen = at;
      const next = readHeld(screenRows(terminalId));
      setHeld((was) => (sameHeld(was, next) ? was : next));
    };
    look();
    const timer = setInterval(look, POLL_MS);
    return () => clearInterval(timer);
  }, [terminalId, watching]);
  return held;
}

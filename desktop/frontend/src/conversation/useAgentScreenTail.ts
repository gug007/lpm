import { useEffect, useState } from "react";
import { interactivePaneOutputAt } from "../components/InteractivePane";
import { screenRows } from "./agentScreen";
import { sameTail, screenTail } from "./screenTail";

const POLL_MS = 400;

/** What a waiting agent's screen ends with, read again only when the terminal
 *  has printed since, and only while it's shown. */
export function useAgentScreenTail(terminalId: string): string[] {
  const [tail, setTail] = useState<string[]>(() => screenTail(screenRows(terminalId)));
  useEffect(() => {
    let seen = -1;
    const read = () => {
      const at = interactivePaneOutputAt(terminalId);
      if (at === seen) return;
      seen = at;
      const next = screenTail(screenRows(terminalId));
      setTail((was) => (sameTail(was, next) ? was : next));
    };
    read();
    const timer = setInterval(read, POLL_MS);
    return () => clearInterval(timer);
  }, [terminalId]);
  return tail;
}

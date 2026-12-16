import { useEffect, useState } from "react";
import { AgentAsks } from "../../bridge/commands";
import { subscribePaneOutput } from "../components/terminal/paneOutput";
import { screenAsks } from "./screenAsks";

// A question draws in a few writes.
const DRAWN_MS = 250;
// Longer than an agent at work goes without drawing its spinner, which stops
// while a question is up.
const QUIET_MS = 500;

/** Whether `terminalId`'s screen asks something its agent's status doesn't say:
 *  before it starts, say, whether to use a project's new MCP server, or while
 *  the status still says it finished, or works: Claude in auto mode reports an
 *  approval only seconds after it asks, so lpm is told of it here. Read again
 *  only once the terminal draws, and from a `working` agent once it stops
 *  drawing, so a chat left open costs nothing; null reads nothing. */
export function useScreenAsk(terminalId: string | null, working = false): boolean {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!terminalId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let asked = false;
    const read = () => {
      timer = undefined;
      const asks = screenAsks(terminalId);
      if (asks && !asked && working) void AgentAsks(terminalId).catch(() => {});
      asked = asks;
      setAsking(asks);
    };
    const stop = subscribePaneOutput(terminalId, () => {
      if (!working || asked) {
        timer ??= setTimeout(read, DRAWN_MS);
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(read, QUIET_MS);
    });
    read();
    return () => {
      stop();
      clearTimeout(timer);
      setAsking(false);
    };
  }, [terminalId, working]);
  return asking;
}

import { useEffect, useState } from "react";
import { readAgentDialog } from "../agentDialogScreen";
import { subscribePaneOutput } from "../components/terminal/paneOutput";
import { screenRows } from "./agentScreen";
import { showsInput } from "./rewindScreen";

// A question draws in a few writes.
const DRAWN_MS = 250;

// A question takes the place of the agent's input box: what reads like one while
// the box is up is a numbered message being written in it, or the answer above it.
const asks = (terminalId: string) => !showsInput(screenRows(terminalId)) && readAgentDialog(terminalId) !== null;

/** Whether `terminalId`'s screen asks something its agent's status doesn't say:
 *  before it starts, say, whether to use a project's new MCP server, or while
 *  the status still says it finished. Read again only once the terminal draws,
 *  so a chat left open costs nothing; null reads nothing. */
export function useScreenAsk(terminalId: string | null): boolean {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!terminalId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      timer = undefined;
      setAsking(asks(terminalId));
    };
    const stop = subscribePaneOutput(terminalId, () => (timer ??= setTimeout(read, DRAWN_MS)));
    read();
    return () => {
      stop();
      clearTimeout(timer);
      setAsking(false);
    };
  }, [terminalId]);
  return asking;
}

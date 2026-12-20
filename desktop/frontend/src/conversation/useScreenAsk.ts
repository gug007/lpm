import { useEffect, useState } from "react";
import { AgentAsks } from "../../bridge/commands";
import { readSandboxAsk } from "../agentDialogSandbox";
import { subscribePaneOutput } from "../components/terminal/paneOutput";
import { screenRows } from "./agentScreen";
import { justAnswered } from "./answeredAsk";
import { screenQuestion } from "./screenAsks";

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
 *  drawing, so a chat left open costs nothing; null reads nothing. A question
 *  already up as the agent starts working may be the one just answered, so lpm
 *  hears of it only if it stays. `aside` is a question asked beside the message
 *  box (agentDialogSandbox), which the agent doesn't wait on: lpm isn't told of
 *  it, and it is read no sooner for it. */
export function useScreenAsk(terminalId: string | null, working = false): { asking: boolean; aside: boolean } {
  const [asking, setAsking] = useState(false);
  const [aside, setAside] = useState(false);
  useEffect(() => {
    if (!terminalId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settle: ReturnType<typeof setTimeout> | undefined;
    let asked = false;
    let told = false;
    const read = () => {
      timer = undefined;
      const question = screenQuestion(terminalId);
      asked = !!question;
      setAsking(asked);
      setAside(!question && !!readSandboxAsk(screenRows(terminalId)));
      if (!working || settle) return;
      const anew = !!question && !justAnswered(terminalId, question);
      if (anew && !told) void AgentAsks(terminalId).catch(() => {});
      told = anew;
    };
    const stop = subscribePaneOutput(terminalId, () => {
      if (!working || asked) {
        timer ??= setTimeout(read, DRAWN_MS);
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(read, QUIET_MS);
    });
    if (working) {
      settle = setTimeout(() => {
        settle = undefined;
        if (asked) read();
      }, QUIET_MS);
    }
    read();
    return () => {
      stop();
      clearTimeout(settle);
      clearTimeout(timer);
      setAsking(false);
      setAside(false);
    };
  }, [terminalId, working]);
  return { asking, aside };
}

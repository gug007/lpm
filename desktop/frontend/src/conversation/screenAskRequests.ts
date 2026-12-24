import { AnswerTabRequest } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { interactiveSessions } from "../components/InteractivePane";
import { asksAside, screenAsks } from "./screenAsks";

interface AskedOf {
  terminalId: string;
  anew?: boolean;
  aside?: boolean;
}

/** Whether `terminalId` asks something once all it has sent is drawn (screenAsks). */
async function drawnScreenAsks({ terminalId, anew, aside }: AskedOf): Promise<boolean> {
  const term = interactiveSessions.get(terminalId)?.term;
  if (!term) return false;
  await new Promise<void>((drawn) => term.write("", drawn));
  return aside ? asksAside(terminalId) : screenAsks(terminalId, anew);
}

/** Tells lpm whether an agent it reported waiting still asks, which only this
 *  window can see while no phone has the screens drawn (remote/dialog.rs). */
export function startScreenAskRequests(): () => void {
  return EventsOn("screen-asks-request", (asked: AskedOf & { request: number }) => {
    drawnScreenAsks(asked)
      .then((asks) => AnswerTabRequest(asked.request, asks))
      .catch(() => {});
  });
}

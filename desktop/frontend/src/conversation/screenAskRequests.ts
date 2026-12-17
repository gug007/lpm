import { AnswerTabRequest } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { interactiveSessions } from "../components/InteractivePane";
import { screenAsks } from "./screenAsks";

/** Whether `terminalId` asks something once all it has sent is drawn (screenAsks). */
async function drawnScreenAsks(terminalId: string, anew?: boolean): Promise<boolean> {
  const term = interactiveSessions.get(terminalId)?.term;
  if (!term) return false;
  await new Promise<void>((drawn) => term.write("", drawn));
  return screenAsks(terminalId, anew);
}

/** Tells lpm whether an agent it reported waiting still asks, which only this
 *  window can see while no phone has the screens drawn (remote/dialog.rs). */
export function startScreenAskRequests(): () => void {
  return EventsOn("screen-asks-request", (asked: { request: number; terminalId: string; anew?: boolean }) => {
    drawnScreenAsks(asked.terminalId, asked.anew)
      .then((asks) => AnswerTabRequest(asked.request, asks))
      .catch(() => {});
  });
}

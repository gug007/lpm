import { AnswerTabRequest } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { interactiveSessions } from "../components/InteractivePane";
import { asksAside, screenAsks, screenQuestion } from "./screenAsks";

interface AskedOf {
  terminalId: string;
  anew?: boolean;
  aside?: boolean;
}

/** Whether this window draws `terminalId`, once all it has sent is drawn. */
async function drawn(terminalId: string): Promise<boolean> {
  const term = interactiveSessions.get(terminalId)?.term;
  if (!term) return false;
  await new Promise<void>((done) => term.write("", done));
  return true;
}

/** Whether `terminalId` asks something (screenAsks). */
async function drawnScreenAsks({ terminalId, anew, aside }: AskedOf): Promise<boolean> {
  if (!(await drawn(terminalId))) return false;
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

/** Gives lpm what a waiting agent asks, for its banner (remote/ask_banner.rs). Only
 *  the window that draws the terminal answers: another's would come first. */
export function startScreenQuestionRequests(): () => void {
  return EventsOn("screen-question-request", ({ terminalId, request }: { terminalId: string; request: number }) => {
    drawn(terminalId)
      .then((here) => (here ? AnswerTabRequest(request, screenQuestion(terminalId)) : undefined))
      .catch(() => {});
  });
}

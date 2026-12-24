import type { AgentDialog } from "../agentDialog";
import { aboveDraft } from "../agentDialogDraft";
import { readAgentDialog } from "../agentDialogScreen";
import { readSandboxAsk } from "../agentDialogSandbox";
import { isSwitchingModel } from "../hooks/useAgentModelSwitch";
import { screenCols, screenRows } from "./agentScreen";
import { justAnswered } from "./answeredAsk";
import { showsInput } from "./rewindScreen";

/** What `terminalId`'s screen asks, if anything. A question takes the place of
 *  the agent's input box, unless the box holds text: what else reads like one while
 *  it is up is a numbered message being written in it, or the answer above it. Nor is a picker lpm is
 *  going through itself the user's to answer. */
export function screenQuestion(terminalId: string): AgentDialog | null {
  const rows = screenRows(terminalId);
  if (isSwitchingModel(terminalId) || (showsInput(rows) && !aboveDraft(rows))) return null;
  return readAgentDialog(terminalId);
}

/** Whether it asks something beside the message box, which still takes messages
 *  (agentDialogSandbox). */
export const asksAside = (terminalId: string): boolean =>
  !!readSandboxAsk(screenRows(terminalId), screenCols(terminalId));

/** Whether it asks something: with `anew`, other than the question just answered. */
export function screenAsks(terminalId: string, anew = false): boolean {
  const question = screenQuestion(terminalId);
  return !!question && !(anew && justAnswered(terminalId, question));
}

import type { AgentDialog } from "../agentDialog";
import { readAgentDialog } from "../agentDialogScreen";
import { isSwitchingModel } from "../hooks/useAgentModelSwitch";
import { screenRows } from "./agentScreen";
import { justAnswered } from "./answeredAsk";
import { showsInput } from "./rewindScreen";

/** What `terminalId`'s screen asks, if anything. A question takes the place of
 *  the agent's input box: what reads like one while the box is up is a numbered
 *  message being written in it, or the answer above it. Nor is a picker lpm is
 *  going through itself the user's to answer. */
export const screenQuestion = (terminalId: string): AgentDialog | null =>
  isSwitchingModel(terminalId) || showsInput(screenRows(terminalId)) ? null : readAgentDialog(terminalId);

/** Whether it asks something: with `anew`, other than the question just answered. */
export function screenAsks(terminalId: string, anew = false): boolean {
  const question = screenQuestion(terminalId);
  return !!question && !(anew && justAnswered(terminalId, question));
}

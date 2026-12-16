import { readAgentDialog } from "../agentDialogScreen";
import { isSwitchingModel } from "../hooks/useAgentModelSwitch";
import { screenRows } from "./agentScreen";
import { showsInput } from "./rewindScreen";

/** Whether `terminalId`'s screen asks something. A question takes the place of
 *  the agent's input box: what reads like one while the box is up is a numbered
 *  message being written in it, or the answer above it. Nor is a picker lpm is
 *  going through itself the user's to answer. */
export const screenAsks = (terminalId: string): boolean =>
  !isSwitchingModel(terminalId) && !showsInput(screenRows(terminalId)) && readAgentDialog(terminalId) !== null;

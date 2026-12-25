import {
  captureInteractivePaneLog,
  hasInteractivePaneSession,
  isInteractivePaneSessionDead,
} from "./components/InteractivePane";
import { heldFromAgent } from "./conversation/heldFromAgent";
import { CARRY_ON } from "./conversation/notices";
import { applyClaude } from "./hooks/claudeModelSwitch";
import { whileSwitching } from "./hooks/modelSwitchLock";
import { submitWhenFree, waitFor, type ModelSwitchRun } from "./hooks/modelSwitchRun";
import { toast } from "./notifications/toast";
import { sendToTerminal } from "./store/terminalTargets";

// How long a project a phone's request just opened has to bring its terminals up.
const ATTACH_MS = 4000;

/** For a Claude tab whose model ran out: switches it to `model`, then tells it
 *  to go on, as a move to another account does. What stops it is said in a
 *  toast, and nothing is told to go on unless the switch landed. */
export async function continueWithModel(
  projectName: string,
  terminalId: string,
  model: { value: string; label: string },
): Promise<void> {
  const live = () => (hasInteractivePaneSession(terminalId) && !isInteractivePaneSessionDead(terminalId) ? true : null);
  await whileSwitching(terminalId, "claude", async () => {
    if (!(await waitFor(live, ATTACH_MS))) {
      toast.error(`Couldn't switch to ${model.label}`, { description: "Claude isn't running in this tab." });
      return;
    }
    if (heldFromAgent({ projectName, terminalId, provider: "claude", launchCmd: undefined })) return;
    const run: ModelSwitchRun = {
      terminalId,
      target: { model: model.value, effort: "" },
      submit: (text) => sendToTerminal(projectName, terminalId, text),
      screen: () => captureInteractivePaneLog(terminalId, 0),
    };
    const landed = await applyClaude(run);
    if (!landed.model || (await submitWhenFree(run, CARRY_ON)) === "sent") return;
    toast.error(`Switched to ${model.label}, but Claude didn't continue`, {
      description: `Send "${CARRY_ON}" to go on.`,
    });
  });
}

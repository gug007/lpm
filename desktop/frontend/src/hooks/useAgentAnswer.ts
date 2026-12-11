import { useEffect, useState } from "react";
import { sameDialog, type AgentDialog, type AgentDialogOption } from "../agentDialog";
import { answerAgentDialog } from "../agentDialogScreen";
import { toast } from "../notifications/toast";

// How long a picked answer may leave the same dialog on screen before it's said
// not to have reached the agent.
const NO_EFFECT_MS = 2500;

/** Answers the dialog on an agent's screen from elsewhere. `waiting` from the
 *  click until the dialog moves on, `stuck` once it should have and hasn't.
 *  `onOpen` shows the agent, for a choice that needs typing. */
export function useAgentAnswer(terminalId: string, dialog: AgentDialog | null, onOpen: () => void) {
  const [sent, setSent] = useState<AgentDialog | null>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    if (!sent) return;
    if (!sameDialog(dialog, sent)) {
      setSent(null);
      setStuck(false);
      return;
    }
    const timer = setTimeout(() => setStuck(true), NO_EFFECT_MS);
    return () => clearTimeout(timer);
  }, [sent, dialog]);

  const answer = async (option: AgentDialogOption) => {
    if (!dialog) return;
    try {
      const result = await answerAgentDialog(terminalId, dialog, option);
      if (result === "changed") {
        toast("The question changed. Check it again before answering.");
        return;
      }
      setStuck(false);
      setSent(dialog);
      if (option.typed) onOpen();
    } catch (err) {
      toast.error(`Couldn't answer: ${String(err)}`);
    }
  };

  return { answer, waiting: sent !== null && !stuck, stuck };
}

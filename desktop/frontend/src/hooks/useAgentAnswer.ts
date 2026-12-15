import { sameDialog, type AgentDialog, type AgentDialogOption } from "../agentDialog";
import { answerAgentDialog } from "../agentDialogScreen";
import { toast } from "../notifications/toast";
import { useSentAnswer } from "./useSentAnswer";

/** Answers the dialog on an agent's screen from elsewhere. `waiting` from the
 *  click until the dialog moves on, `stuck` once it should have and hasn't.
 *  `onOpen` shows the agent, for a choice that needs typing. */
export function useAgentAnswer(terminalId: string, dialog: AgentDialog | null, onOpen: () => void) {
  const { markSent, waiting, stuck } = useSentAnswer(dialog, sameDialog);

  const answer = async (option: AgentDialogOption) => {
    if (!dialog) return;
    try {
      const result = await answerAgentDialog(terminalId, dialog, option);
      if (result === "changed") {
        toast("The question changed. Check it again before answering.");
        return;
      }
      markSent(dialog);
      if (option.typed) onOpen();
    } catch (err) {
      toast.error(`Couldn't answer: ${String(err)}`);
    }
  };

  return { answer, waiting, stuck };
}

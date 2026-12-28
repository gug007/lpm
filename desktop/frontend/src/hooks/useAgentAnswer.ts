import { useState } from "react";
import { sameDialog, type AgentDialog, type AgentDialogOption } from "../agentDialog";
import { actOnAgentDialog, answerAgentDialog, writeAgentDialog } from "../agentDialogScreen";
import { toast } from "../notifications/toast";
import { useSentAnswer } from "./useSentAnswer";

/** Answers the dialog on an agent's screen from elsewhere: `answer` picks a
 *  choice, `write` answers in the words typed for one that takes them, `goTo`
 *  goes to another of a form's questions.
 *  `waiting` from then until the dialog moves on, `stuck` once it should have
 *  and hasn't. `onOpen` shows the agent, for a choice picked that needs typing. */
export function useAgentAnswer(terminalId: string, dialog: AgentDialog | null, onOpen: () => void) {
  const { markSent, waiting, stuck } = useSentAnswer(dialog, sameDialog);
  const [writing, setWriting] = useState(false);

  const deliver = async (
    send: (shown: AgentDialog) => Promise<"sent" | "changed">,
    answers = true,
  ): Promise<boolean> => {
    if (!dialog) return false;
    try {
      if ((await send(dialog)) === "changed") {
        toast("The question changed. Check it again before answering.");
        return false;
      }
      if (answers) markSent(dialog);
      return true;
    } catch (err) {
      toast.error(`Couldn't answer: ${String(err)}`);
      return false;
    }
  };

  const answer = async (option: AgentDialogOption) => {
    const sent = await deliver((shown) => answerAgentDialog(terminalId, shown, option));
    if (sent && option.typed) onOpen();
  };

  const write = async (option: AgentDialogOption, text: string) => {
    setWriting(true);
    await deliver((shown) => writeAgentDialog(terminalId, shown, option, text));
    setWriting(false);
  };

  const goTo = (to: number) => deliver((shown) => actOnAgentDialog(terminalId, shown, { kind: "tab", to }), false);

  return { answer, write, goTo, waiting: waiting || writing, stuck };
}

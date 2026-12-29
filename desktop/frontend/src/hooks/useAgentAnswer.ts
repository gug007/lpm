import { useEffect, useMemo, useRef, useState } from "react";
import { sameDialog, toggles, type AgentDialog, type AgentDialogOption } from "../agentDialog";
import { actOnAgentDialog, answerAgentDialog, writeAgentDialog } from "../agentDialogScreen";
import { dropAskDrafts } from "../askDrafts";
import { addDraftedChoice } from "../conversation/draftedChoice";
import { toast } from "../notifications/toast";
import { useSentAnswer } from "./useSentAnswer";

const written = (dialog: AgentDialog | null) => dialog?.options.map((option) => option.text ?? "").join("\0");
interface Asked {
  dialog: AgentDialog;
  since?: number | null;
}
const sameAnswers = (shown: Asked | null, sent: Asked) =>
  !!shown &&
  shown.since === sent.since &&
  sameDialog(shown.dialog, sent.dialog) &&
  written(shown.dialog) === written(sent.dialog);

/** Answers the dialog on an agent's screen from elsewhere: `answer` picks a
 *  choice, `write` answers in the words typed for one that takes them, `goTo`
 *  goes to another of a form's questions, which answers nothing.
 *  `waiting` from then until the dialog moves on, `stuck` once it should have
 *  and hasn't. A box ticked doesn't hold up the next. `onOpen` shows the agent,
 *  for a choice picked that needs typing. `since` is when it began to wait, which
 *  tells a question from the same one asked again. */
export function useAgentAnswer(
  terminalId: string,
  dialog: AgentDialog | null,
  onOpen: () => void,
  since?: number | null,
) {
  const asked = useMemo(() => (dialog ? { dialog, since } : null), [dialog, since]);
  const { markSent, waiting, stuck } = useSentAnswer(asked, sameAnswers);
  // The question answered in the user's own words, which go once it does.
  const wrote = useRef<AgentDialog | null>(null);
  useEffect(() => {
    if (!wrote.current || waiting || stuck) return;
    dropAskDrafts(terminalId, wrote.current);
    wrote.current = null;
  }, [terminalId, waiting, stuck]);
  const [writing, setWriting] = useState(false);
  const [ticking, setTicking] = useState(false);

  const deliver = async (
    send: (shown: AgentDialog) => Promise<"sent" | "changed" | "long">,
    as: "answer" | "tick" | "tab" = "answer",
  ): Promise<boolean> => {
    if (!asked) return false;
    try {
      const result = await send(asked.dialog);
      if (result === "long") return false;
      if (result === "changed") {
        toast("The question changed. Check it again before answering.");
        return false;
      }
      // Two quick ticks of one box leave the question as it was: the first is watched for both.
      if (as === "answer" || (as === "tick" && !waiting)) markSent(asked);
      return true;
    } catch (err) {
      toast.error(`Couldn't answer: ${String(err)}`);
      return false;
    }
  };

  const answer = async (option: AgentDialogOption) => {
    setTicking(toggles(option));
    const sent = await deliver(async (shown) => {
      const added = await addDraftedChoice(terminalId, shown, option);
      if (added !== "sent") return added;
      return answerAgentDialog(terminalId, shown, option);
    }, toggles(option) ? "tick" : "answer");
    if (sent && dialog && !toggles(option)) dropAskDrafts(terminalId, dialog);
    if (sent && option.typed) onOpen();
  };

  const write = async (option: AgentDialogOption, text: string) => {
    setWriting(true);
    setTicking(false);
    const sent = await deliver((shown) => writeAgentDialog(terminalId, shown, option, text));
    if (sent && option.checked === undefined) wrote.current = dialog;
    setWriting(false);
  };

  const goTo = (to: number) => deliver((shown) => actOnAgentDialog(terminalId, shown, { kind: "tab", to }), "tab");

  return { answer, write, goTo, waiting: (waiting && !ticking) || writing, stuck };
}

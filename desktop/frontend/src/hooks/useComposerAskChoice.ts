import { useCallback, useEffect, useState } from "react";
import type { AgentDialog, AgentDialogOption } from "../agentDialog";
import { amendBox } from "../agentDialogInput";
import { readAgentDialog, useAgentDialog } from "../agentDialogScreen";
import { sameQuestion } from "../conversation/ask";
import { answerInComposer, useAskAnswer } from "../store/askAnswer";

const NONE: AgentDialogOption[] = [];
const takeNotes = (dialog: AgentDialog | null) => dialog?.options.filter((option) => option.amends) ?? NONE;

// A message sent while the agent waits for a yes or a no it takes a note with:
// `offer` holds it for one of the two to be picked, until the question leaves
// the screen, and `answer` makes the message box's words that answer's note.
export function useComposerAskChoice(terminalId: string, agent: string) {
  const [asked, setAsked] = useState<AgentDialog | null>(null);
  const dialog = useAgentDialog(asked ? terminalId : null);

  const writing = useAskAnswer((s) => s.targets[terminalId] !== undefined);

  useEffect(() => setAsked(null), [terminalId, writing]);
  useEffect(() => {
    if (asked && !sameQuestion(asked, dialog ?? readAgentDialog(terminalId))) setAsked(null);
  }, [asked, dialog, terminalId]);

  const offer = useCallback((onScreen: AgentDialog | null): boolean => {
    if (takeNotes(onScreen).length === 0) return false;
    setAsked(onScreen);
    return true;
  }, []);
  const answer = useCallback(
    (picked: AgentDialogOption): boolean => {
      const now = readAgentDialog(terminalId);
      const option = sameQuestion(asked, now) ? takeNotes(now).find((o) => o.key === picked.key) : undefined;
      setAsked(null);
      return !!now && !!option && answerInComposer(terminalId, now, amendBox(option, agent));
    },
    [asked, terminalId, agent],
  );
  const cancel = useCallback(() => setAsked(null), []);

  return { answers: takeNotes(asked), offer, answer, cancel };
}

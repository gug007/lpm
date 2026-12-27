import { refuses, type AgentDialogOption } from "../agentDialog";
import { ASK_LINE_BUTTON, ComposerAskLine } from "./ComposerAskLine";

// Over the message box when a message was sent while the agent waits for a yes
// or a no: it goes with either, as the question card's note buttons do.
export function ComposerAskChoice({
  agent,
  answers,
  canSend,
  onPick,
  onCancel,
}: {
  agent: string;
  /** The answers that take a note. */
  answers: AgentDialogOption[];
  canSend: boolean;
  onPick: (answer: AgentDialogOption) => void;
  onCancel: () => void;
}) {
  return (
    <ComposerAskLine
      what={`${agent} waits for a yes or no`}
      about="Your message goes with the answer"
      close="Don't send it now"
      onClose={onCancel}
    >
      {answers.map((answer) => (
        <button key={answer.key} type="button" disabled={!canSend} onClick={() => onPick(answer)} className={ASK_LINE_BUTTON}>
          Send with {refuses(answer) ? "No" : "Yes"}
        </button>
      ))}
    </ComposerAskLine>
  );
}

import { askAnswerAbout, askAnswerWhat, type AskAnswerTarget } from "../store/askAnswer";
import { ASK_LINE_BUTTON, ComposerAskLine } from "./ComposerAskLine";

// Over the message box while it writes the answer to the agent's question:
// which question, a plan's other way to send it (with a yes), and a way out.
export function ComposerAskBanner({
  target,
  canSend,
  onApprove,
  onCancel,
}: {
  target: AskAnswerTarget;
  canSend: boolean;
  onApprove: () => void;
  onCancel: () => void;
}) {
  const { dialog, option } = target;
  return (
    <ComposerAskLine what={askAnswerWhat(option)} about={askAnswerAbout(dialog)} close="Don't answer here" onClose={onCancel}>
      {option.approves && (
        <button type="button" disabled={!canSend} onClick={onApprove} className={ASK_LINE_BUTTON}>
          Approve with this feedback
        </button>
      )}
    </ComposerAskLine>
  );
}

import { useState } from "react";
import { refuses, type AgentDialogOption } from "../../agentDialog";
import { answerAgentDialog, useAgentDialog } from "../../agentDialogScreen";
import { asksAboutPlan } from "../../conversation/planAsk";
import { useAnswerClick } from "../../hooks/useAnswerClick";
import { useEventListener } from "../../hooks/useEventListener";
import { toast } from "../../notifications/toast";
import { answerInComposer, settleAskAnswer } from "../../store/askAnswer";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationAskOption } from "./ConversationAskOption";

// The question a plan waits on, under its full page, with the card's own
// answers. Picked, one answers the agent and closes the page; what to change is
// written in the message box.
export function ConversationProposalAnswers({ terminalId, onClose }: { terminalId: string; onClose: () => void }) {
  const shown = useAgentDialog(terminalId);
  const dialog = shown && asksAboutPlan(shown) ? shown : null;
  const counts = useAnswerClick(dialog);
  const [changed, setChanged] = useState(false);

  const pick = async (option: AgentDialogOption) => {
    if (!dialog) return;
    if (option.input) {
      answerInComposer(terminalId, dialog, option);
      return onClose();
    }
    try {
      if ((await answerAgentDialog(terminalId, dialog, option)) === "changed") return setChanged(true);
    } catch (err) {
      toast.error(`Couldn't answer: ${String(err)}`);
      return;
    }
    settleAskAnswer(terminalId, { dialog, option });
    if (refuses(option)) focusComposer(terminalId);
    onClose();
  };

  useEventListener(
    "keydown",
    (e) => {
      if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const option = dialog?.options.find((o) => o.key === e.key);
      if (!option) return;
      e.preventDefault();
      void pick(option);
    },
    document,
    dialog !== null,
  );

  if (!dialog) return null;
  return (
    <footer className="@container flex shrink-0 flex-col gap-2.5 border-t border-[var(--border)] px-5 pb-3.5 pt-3">
      <p className="text-[13px] font-semibold">{dialog.question}</p>
      <div className="flex flex-wrap gap-1.5">
        {dialog.options.map((option) => (
          <ConversationAskOption
            key={option.key}
            option={{ ...option, selected: false }}
            listed={false}
            onPick={(e) => counts(e, option) && void pick(option)}
          />
        ))}
      </div>
      {changed && <p className="text-xs text-[var(--accent-red-text)]">The question changed on screen. Look again.</p>}
    </footer>
  );
}

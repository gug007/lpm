import { useState } from "react";
import { refuses, type AgentDialogOption } from "../../agentDialog";
import { answerAgentDialog, useAgentDialog, writeAgentDialog } from "../../agentDialogScreen";
import { providerMeta } from "../../agentStatus";
import { askDraftKey } from "../../askDrafts";
import { asksAboutPlan } from "../../conversation/planAsk";
import { useAnswerClick } from "../../hooks/useAnswerClick";
import { useEventListener } from "../../hooks/useEventListener";
import { toast } from "../../notifications/toast";
import { answerInComposer, settleAskAnswer } from "../../store/askAnswer";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationAskInput } from "./ConversationAskInput";
import { ConversationAskOption } from "./ConversationAskOption";
import { useConversationScope } from "./conversationScope";

// The question a plan waits on, under its full page, with the card's own
// answers. Picked, one answers the agent and closes the page; what to change is
// written in the message box, or here when the box is hidden.
export function ConversationProposalAnswers({ terminalId, onClose }: { terminalId: string; onClose: () => void }) {
  const agent = providerMeta(useConversationScope().session.provider).short;
  const shown = useAgentDialog(terminalId);
  const dialog = shown && asksAboutPlan(shown) ? shown : null;
  const counts = useAnswerClick(dialog);
  const [changed, setChanged] = useState(false);
  const [writing, setWriting] = useState(false);
  const box = writing ? dialog?.options.find((option) => option.input) : undefined;

  const pick = async (option: AgentDialogOption) => {
    if (!dialog) return;
    if (option.input) {
      if (!answerInComposer(terminalId, dialog, option)) return setWriting(true);
      return onClose();
    }
    await deliver(option, () => answerAgentDialog(terminalId, dialog, option));
  };

  const deliver = async (option: AgentDialogOption, send: () => Promise<"sent" | "changed">) => {
    if (!dialog) return;
    try {
      if ((await send()) === "changed") return setChanged(true);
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
      if (e.target instanceof HTMLInputElement || e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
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
      {box && (
        <ConversationAskInput
          agent={agent}
          option={box}
          draftKey={askDraftKey(terminalId, dialog, box)}
          onSend={(text, approve) => void deliver(box, () => writeAgentDialog(terminalId, dialog, box, text, approve))}
          onClose={() => setWriting(false)}
        />
      )}
      {changed && <p className="text-xs text-[var(--accent-red-text)]">The question changed on screen. Look again.</p>}
    </footer>
  );
}

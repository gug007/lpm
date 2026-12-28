import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { AgentDialog, AgentDialogOption } from "../../agentDialog";
import { askDraftKey, draftedChoice } from "../../askDrafts";
import { askAnswers, stepAsked } from "../../conversation/ask";
import { askKey } from "../../conversation/askKeys";
import { endsQuestion } from "../../conversation/endsQuestion";
import type { ToolItem } from "../../conversation/types";
import { useAnswerClick } from "../../hooks/useAnswerClick";
import { AgentAskStep } from "../AgentAskStep";
import { PINNED, SCROLLING_CARD } from "../conversation/askPinned";
import { ConversationAskChat } from "../conversation/ConversationAskChat";
import { ConversationAskEnd } from "../conversation/ConversationAskEnd";
import { ConversationAskInput } from "../conversation/ConversationAskInput";
import { ConversationAskOption } from "../conversation/ConversationAskOption";
import { ConversationAskOptions } from "../conversation/ConversationAskOptions";
import { ConversationAskStep } from "../conversation/ConversationAskStep";
import { ConversationAskTabs } from "../conversation/ConversationAskTabs";

interface AskInFullPeerProps {
  terminalId: string;
  agent: string;
  since: number | null;
  steps: ToolItem[];
  dialog: AgentDialog;
  waiting: boolean;
  stuck: boolean;
  actions: ReactNode;
  onPick: (option: AgentDialogOption) => void;
  /** Absent where the agent's computer can't take a written answer from here. */
  onWrite?: (option: AgentDialogOption, text: string) => void;
  /** Absent where it can't go to another of a form's questions from here. */
  onTab?: (to: number) => void;
  onClose: () => void;
}

/** The question of an agent on a paired computer, which reads its screen and
 *  types the answers there: what the chat's card shows and answers, but for
 *  what needs the screen itself, as a preview or a note does. */
export function AskInFullPeer({
  terminalId,
  agent,
  since,
  steps,
  dialog,
  waiting,
  stuck,
  actions,
  onPick,
  onWrite,
  onTab,
  onClose,
}: AskInFullPeerProps) {
  const card = useRef<HTMLElement>(null);
  const counts = useAnswerClick(dialog);
  const [writing, setWriting] = useState(() => (onWrite && draftedChoice(terminalId, dialog)?.key) ?? null);
  const box = onWrite && dialog.options.find((option) => option.input && option.key === writing);
  const { submit } = dialog;

  const pick = (option: AgentDialogOption) => {
    if (waiting) return;
    if (option.input && onWrite) return setWriting(option.key);
    setWriting(null);
    onPick(option);
    if (endsQuestion(dialog, option)) onClose();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.repeat) return;
    if ((e.key === " " || e.key === "Enter") && e.target instanceof HTMLButtonElement) return;
    const key = askKey(e, dialog);
    if (!key || !("pick" in key)) return;
    e.preventDefault();
    e.stopPropagation();
    pick(key.pick);
  };
  const { chat } = askAnswers(dialog);
  const end = <ConversationAskEnd place={dialog.place} since={since} actions={actions} onShowTerminal={onClose} />;
  const refocus = () => card.current?.focus({ preventScroll: true });

  return (
    <section
      ref={card}
      tabIndex={-1}
      aria-label={`${agent}'s question`}
      aria-busy={waiting}
      onKeyDown={onKeyDown}
      className={SCROLLING_CARD}
    >
      {dialog.tabs && (
        <div className="flex items-start gap-3">
          {onTab ? (
            <ConversationAskTabs tabs={dialog.tabs} disabled={waiting} onPick={onTab} />
          ) : (
            <AgentAskStep tabs={dialog.tabs} />
          )}
          {end}
        </div>
      )}
      <ConversationAskStep agent={agent} step={stepAsked(steps, dialog)} dialog={dialog} end={!dialog.tabs && end} />
      <ConversationAskOptions dialog={dialog} onPick={(e, option) => counts(e, option) && pick(option)} />
      {box && (
        <ConversationAskInput
          key={`${dialog.question}\0${box.key}`}
          agent={agent}
          option={box}
          draftKey={askDraftKey(terminalId, dialog, box)}
          onSend={(text) => {
            onWrite(box, text);
            if (endsQuestion(dialog, box)) return onClose();
            setWriting(null);
            refocus();
          }}
          onClose={() => {
            setWriting(null);
            refocus();
          }}
        />
      )}
      {submit && (
        <div className={`flex ${PINNED}`}>
          <ConversationAskOption option={submit} listed={false} onPick={(e) => counts(e, submit) && pick(submit)} />
        </div>
      )}
      {chat && (
        <div className="flex">
          <ConversationAskChat option={chat} onPick={(e) => counts(e, chat) && pick(chat)} />
        </div>
      )}
      {stuck && <p className="text-xs text-[var(--text-muted)]">That didn't reach the agent. Try again, or open its tab.</p>}
    </section>
  );
}

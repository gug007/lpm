import { MessageCircleQuestion } from "lucide-react";
import type { ClosingQuestion } from "../../conversation/closingQuestion";
import { LINK_BUTTON, PILL_BUTTON, useConversationScope } from "./conversationScope";

// Under a finished reply whose closing question offers answers: who's waiting
// on the reader, those answers, sent as they are, and the way to write another.
// A question that offers none gets no row: the reply already shows it, and the
// composer already says it takes the answer.
export function ConversationAskedReply({
  agent,
  asked,
  onAnswer,
}: {
  agent: string;
  asked: ClosingQuestion;
  onAnswer: () => void;
}) {
  const { send } = useConversationScope();
  return (
    <div role="group" aria-label={`${agent} asked you a question`} className="flex flex-wrap items-center gap-2 text-xs">
      <span className="mr-1 flex items-center gap-1.5 font-medium text-[var(--accent-amber-text)]">
        <MessageCircleQuestion size={14} aria-hidden="true" />
        {agent} asked you a question
      </span>
      {asked.options.map((option) => (
        <button key={option} type="button" onClick={() => send(option)} className={PILL_BUTTON}>
          {option}
        </button>
      ))}
      <button type="button" onClick={onAnswer} className={LINK_BUTTON}>
        Something else…
      </button>
    </div>
  );
}

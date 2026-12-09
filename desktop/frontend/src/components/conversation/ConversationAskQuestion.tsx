import { useState } from "react";
import type { ClosingQuestion } from "../../conversation/closingQuestion";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationAskHeader } from "./ConversationAskHeader";
import { ConversationScreenTail } from "./ConversationScreenTail";
import { ASK_CARD, LINK_BUTTON, PILL_BUTTON, useConversationScope } from "./conversationScope";

// A waiting agent whose reply ends on a question, with no dialog on its screen:
// it waits at its own input, so the card asks the question, the answers it
// offers go as they are, and the message box takes any other. The terminal's
// screen is a click away, and read only while it shows.
export function ConversationAskQuestion({
  terminalId,
  agent,
  since,
  question,
  onShowTerminal,
}: {
  terminalId: string;
  agent: string;
  since: number | null;
  question: ClosingQuestion;
  onShowTerminal: () => void;
}) {
  const { send } = useConversationScope();
  const [screen, setScreen] = useState(false);
  const [sent, setSent] = useState(false);
  if (sent) return <p className="text-xs text-[var(--text-muted)]">Sent</p>;
  return (
    <section aria-label={`${agent}'s question`} className={`flex flex-col gap-2.5 rounded-[14px] p-3.5 ${ASK_CARD}`}>
      <ConversationAskHeader
        agent={agent}
        asking
        since={since}
        onShowTerminal={onShowTerminal}
        screen={{ open: screen, onToggle: () => setScreen(!screen) }}
      />
      <p className="break-words text-[15px] font-semibold leading-snug text-[var(--text-primary)]">{question.question}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {question.options.map((option) => (
          <button key={option} type="button" onClick={() => send(option) && setSent(true)} className={PILL_BUTTON}>
            {option}
          </button>
        ))}
        <button type="button" onClick={() => focusComposer(terminalId)} className={`${LINK_BUTTON} px-1.5`}>
          {question.options.length > 0 ? "Something else…" : "Reply below…"}
        </button>
      </div>
      {screen && (
        <div className="flex flex-col gap-1.5">
          <ConversationScreenTail terminalId={terminalId} />
          <button type="button" onClick={onShowTerminal} className={`${LINK_BUTTON} self-start`}>
            Answer in terminal
          </button>
        </div>
      )}
    </section>
  );
}

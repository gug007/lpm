import { ChevronDown, SquareTerminal } from "lucide-react";
import { useState } from "react";
import { shortQuestion, type ClosingQuestion } from "../../conversation/closingQuestion";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationAskWait } from "./ConversationAskWait";
import { ConversationScreenTail } from "./ConversationScreenTail";
import { ASK_CARD, ASK_DOT, LINK_BUTTON, PILL_BUTTON, useConversationScope } from "./conversationScope";

const SCREEN_BUTTON =
  "inline-flex h-[26px] shrink-0 items-center gap-0.5 rounded-md px-1.5 text-[var(--text-secondary)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]";

// The question a reply ends on, on one line over the message box: the reply
// asks it whole, so this only names it, beside the answers it offers, which go
// as they are. The message box takes any other. While the agent waits at its
// own input, how long it has and its terminal's screen, read only while it shows.
export function ConversationAskQuestion({
  terminalId,
  agent,
  since = null,
  question,
  onShowTerminal,
}: {
  terminalId: string;
  agent: string;
  since?: number | null;
  question: ClosingQuestion;
  /** Given while the agent waits: the way to its terminal. */
  onShowTerminal?: () => void;
}) {
  const { send } = useConversationScope();
  const [screen, setScreen] = useState(false);
  const [sent, setSent] = useState(false);
  if (sent) return <p className="text-xs text-[var(--text-muted)]">Sent</p>;
  return (
    <section
      aria-label={`${agent}'s question`}
      className={`flex min-h-0 flex-col gap-2 overflow-y-auto rounded-[12px] px-3 py-2 ${ASK_CARD}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
        <p className="flex min-w-[min(13rem,100%)] flex-1 items-center gap-2" title={question.question}>
          <span aria-hidden="true" className={ASK_DOT} />
          <span className="min-w-0 truncate text-[13px] font-semibold text-[var(--text-primary)]">
            {shortQuestion(question.question)}
          </span>
          {since !== null && <ConversationAskWait since={since} />}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {question.options.map((option) => (
            <button key={option} type="button" onClick={() => send(option) && setSent(true)} className={PILL_BUTTON}>
              {option}
            </button>
          ))}
          <button type="button" onClick={() => focusComposer(terminalId)} className={`${LINK_BUTTON} px-1.5`}>
            {question.options.length > 0 ? "Something else…" : "Reply below…"}
          </button>
          {onShowTerminal && (
            <button
              type="button"
              aria-label="Terminal screen"
              title="Terminal screen"
              aria-expanded={screen}
              onClick={() => setScreen(!screen)}
              className={SCREEN_BUTTON}
            >
              <SquareTerminal size={13} aria-hidden="true" />
              <ChevronDown size={12} aria-hidden="true" className={`transition-transform ${screen ? "rotate-180" : ""}`} />
            </button>
          )}
        </div>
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

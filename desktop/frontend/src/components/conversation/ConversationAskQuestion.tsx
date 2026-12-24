import { ChevronDown, SquareTerminal } from "lucide-react";
import { useState } from "react";
import { shortQuestion, type ClosingQuestion } from "../../conversation/closingQuestion";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationAskQuestionFold } from "./ConversationAskQuestionFold";
import { ConversationAskWait } from "./ConversationAskWait";
import { ConversationScreenTail } from "./ConversationScreenTail";
import { ASK_CARD, ASK_DOT, LINK_BUTTON, PILL_BUTTON, useConversationScope } from "./conversationScope";

const TOGGLE =
  "inline-flex h-[26px] shrink-0 items-center gap-0.5 rounded-md px-1.5 text-[var(--text-secondary)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]";

// The question a reply ends on, whole, over the message box: beside the answers
// it offers, which go as they are, or over them when it needs the line to
// itself. The message box takes any other. It folds to one line, `folded`, to
// leave the chat the room. While the agent waits at its own input, how long it
// has and its terminal's screen, read only while it shows.
export function ConversationAskQuestion({
  terminalId,
  agent,
  since = null,
  question,
  folded = false,
  onFold,
  onShowTerminal,
}: {
  terminalId: string;
  agent: string;
  since?: number | null;
  question: ClosingQuestion;
  folded?: boolean;
  onFold?: (folded: boolean) => void;
  /** Given while the agent waits: the way to its terminal. */
  onShowTerminal?: () => void;
}) {
  const { send } = useConversationScope();
  const [screen, setScreen] = useState(false);
  const [sent, setSent] = useState(false);
  if (sent) return <p className="text-xs text-[var(--text-muted)]">Sent</p>;
  const asks = shortQuestion(question.question);
  if (folded && onFold) {
    return <ConversationAskQuestionFold agent={agent} question={asks} since={since} onUnfold={() => onFold(false)} />;
  }
  return (
    <section
      aria-label={`${agent}'s question`}
      className={`flex min-h-0 flex-col gap-2 overflow-y-auto rounded-[12px] px-3 py-2 ${ASK_CARD}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs leading-5">
        <p className="flex min-w-0 flex-[999_1_auto] gap-2" title={question.question}>
          <span aria-hidden="true" className={`mt-[6.5px] ${ASK_DOT}`} />
          <span className="min-w-0 text-[13px] font-semibold text-[var(--text-primary)] [overflow-wrap:anywhere]">{asks}</span>
          {since !== null && <ConversationAskWait since={since} />}
        </p>
        <div className="flex flex-auto flex-wrap items-center gap-1.5">
          {question.options.map((option) => (
            <button key={option} type="button" onClick={() => send(option) && setSent(true)} className={PILL_BUTTON}>
              {option}
            </button>
          ))}
          <button type="button" onClick={() => focusComposer(terminalId)} className={`${LINK_BUTTON} px-1.5`}>
            {question.options.length > 0 ? "Something else…" : "Reply below…"}
          </button>
          <span className="ml-auto flex items-center gap-0.5">
            {onShowTerminal && (
              <button
                type="button"
                aria-label="Terminal screen"
                title="Terminal screen"
                aria-expanded={screen}
                onClick={() => setScreen(!screen)}
                className={TOGGLE}
              >
                <SquareTerminal size={13} aria-hidden="true" />
                <ChevronDown size={12} aria-hidden="true" className={`transition-transform ${screen ? "rotate-180" : ""}`} />
              </button>
            )}
            {onFold && (
              <button
                type="button"
                aria-label="Fold the question"
                title="Fold the question"
                aria-expanded="true"
                onClick={() => onFold(true)}
                className={TOGGLE}
              >
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            )}
          </span>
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

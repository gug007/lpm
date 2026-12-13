import type { ReactNode } from "react";
import { CircleDot, ExternalLink, MessagesSquare } from "lucide-react";
import { FeedbackBotMessage } from "./FeedbackBotMessage";
import { FeedbackKindPicker } from "./FeedbackKindPicker";
import type { FeedbackKind } from "./feedbackDraft";
import { FEEDBACK_KINDS, SUBMIT_LABEL, type FeedbackKindOption } from "./feedbackKinds";
import { BTN_PRIMARY } from "./ui/buttons";

const NAMES: Record<FeedbackKind, { guessed: string; picked: string }> = {
  bug: { guessed: "Sounds like a bug.", picked: "A bug, then." },
  suggestion: { guessed: "Sounds like an idea.", picked: "An idea, then." },
  question: { guessed: "Sounds like a question.", picked: "A question, then." },
};

function replyLine(kind: FeedbackKind, guessed: boolean): ReactNode {
  const name = guessed ? NAMES[kind].guessed : NAMES[kind].picked;
  if (kind === "bug") {
    return (
      <>
        {name}{" "}
        <strong className="font-semibold text-[var(--accent-green-text)]">
          Most bugs are fixed within a day.
        </strong>{" "}
        Here's the issue it opens:
      </>
    );
  }
  return kind === "suggestion" ? (
    <>{name} It starts a GitHub discussion where others can upvote it:</>
  ) : (
    <>{name} It starts a Q&A discussion anyone can answer:</>
  );
}

export function FeedbackReply({
  option,
  guessed,
  title,
  meta,
  onPick,
}: {
  option: FeedbackKindOption;
  guessed: boolean;
  title: string;
  meta: string;
  onPick: (kind: FeedbackKind) => void;
}) {
  return (
    <>
      <FeedbackBotMessage>
        {replyLine(option.value, guessed)}
      </FeedbackBotMessage>
      <div className="ml-[34px] max-w-[540px] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)]/50">
        <div className="px-3.5 py-3">
          <p className="flex items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]">
            {option.target === "issue" ? (
              <CircleDot size={13} strokeWidth={2} className="shrink-0" />
            ) : (
              <MessagesSquare size={13} strokeWidth={2} className="shrink-0" />
            )}
            Opens as a {option.where}
          </p>
          <p className="mt-1.5 break-words text-[14px] font-semibold leading-snug text-[var(--text-primary)]">
            {title}
          </p>
          <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">Your whole message, plus {meta}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--border)] bg-[var(--bg-primary)]/40 px-3.5 py-2.5">
          <span className="text-[11.5px] text-[var(--text-muted)]">Not right?</span>
          <FeedbackKindPicker choices={FEEDBACK_KINDS} value={option.value} onPick={onPick} />
          <span className="flex-1" />
          <button
            type="submit"
            disabled={!title}
            className={`${BTN_PRIMARY} flex shrink-0 items-center gap-1.5`}
          >
            {SUBMIT_LABEL[option.target]}
            <ExternalLink size={12} strokeWidth={2} />
          </button>
        </div>
      </div>
    </>
  );
}

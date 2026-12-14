import { MessageCircleQuestion } from "lucide-react";
import { useTalkStore } from "../../store/talk";
import { useTTSStore } from "../../store/tts";
import { BTN_QUIET, BTN_SECONDARY } from "../ui/buttons";
import { FLOATING_CARD, FLOATING_CARD_TILE } from "../ui/floatingCard";
import { TalkHeard } from "./TalkHeard";

const quiet = () => {
  const tts = useTTSStore.getState();
  if (tts.source === "talk") tts.stopReading();
};

// What a question was answered with: a sentence and a few lines, read aloud
// when the question was spoken. Nothing to approve.
export function TalkAnswerCard() {
  const answer = useTalkStore((s) => s.answer);
  const { close, sayAgain } = useTalkStore.getState();
  const done = () => {
    quiet();
    close();
  };

  if (!answer) return null;
  return (
    <section
      aria-labelledby="talk-answer-title"
      className={FLOATING_CARD}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        done();
      }}
    >
      <div className="flex items-start gap-2.5">
        <span aria-hidden className={FLOATING_CARD_TILE}>
          <MessageCircleQuestion size={15} />
        </span>
        <div aria-live="polite" className="min-w-0 flex-1">
          <h2 id="talk-answer-title" className="break-words text-sm font-semibold text-[var(--text-primary)]">
            {answer.title}
          </h2>
          {answer.lines.length > 0 && (
            <ul className="mt-1 flex flex-col gap-0.5">
              {answer.lines.map((line, i) => (
                <li key={i} className="break-words text-xs leading-relaxed text-[var(--text-secondary)]">
                  {line}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <TalkHeard fixed />
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={done} className={BTN_QUIET}>
          Close
        </button>
        <button
          type="button"
          autoFocus
          onClick={() => {
            quiet();
            sayAgain();
          }}
          className={BTN_SECONDARY}
        >
          Ask something else
        </button>
      </div>
    </section>
  );
}

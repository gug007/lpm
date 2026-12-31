import { AudioLines } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTalkStore } from "../../store/talk";
import { BTN_QUIET } from "../ui/buttons";
import { FLOATING_CARD, FLOATING_CARD_TILE } from "../ui/floatingCard";
import { TalkHeard } from "./TalkHeard";

// Why there is no plan, or why it didn't run, with the sentence as it was heard
// to edit or say again.
export function TalkFailure() {
  const cardRef = useRef<HTMLElement>(null);
  const failure = useTalkStore((s) => s.failure);
  const changing = useTalkStore((s) => s.base !== null);
  const { close } = useTalkStore.getState();

  // It takes focus as it appears, when the sentence's field that held it has
  // just gone, so Escape is the card's.
  useEffect(() => {
    const held = document.activeElement;
    if (!held || held === document.body) cardRef.current?.focus();
  }, []);

  if (!failure) return null;
  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      aria-labelledby="talk-failure-title"
      className={`${FLOATING_CARD} outline-none`}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        close();
      }}
    >
      <div className="flex items-start gap-2.5">
        <span className={FLOATING_CARD_TILE}>
          <AudioLines size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="talk-failure-title" className="text-sm font-semibold text-[var(--text-primary)]">
            {failure.title}
          </h2>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--text-secondary)]">
            {failure.message}
          </p>
        </div>
      </div>
      <TalkHeard fixed={false} />
      <div className="flex items-center justify-end">
        <button type="button" onClick={close} className={BTN_QUIET}>
          {changing ? "Back to the plan" : "Cancel"}
        </button>
      </div>
    </section>
  );
}

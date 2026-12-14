import { useLayoutEffect, useRef } from "react";
import { ArrowUp } from "lucide-react";
import { enterHint } from "../shortcutHints";
import { BTN_PRIMARY_TONE } from "./ui/buttons";

const MAX_HEIGHT = 200;

export function FeedbackComposer({
  text,
  onText,
  onSend,
}: {
  text: string;
  onText: (text: string) => void;
  onSend: () => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
  }, [text]);

  return (
    <div className="shrink-0 border-t border-[var(--border)] px-5 py-3">
      <div className="mx-auto flex max-w-[672px] items-end gap-2 rounded-[14px] border border-[var(--border)] bg-[var(--bg-secondary)] py-1.5 pl-3.5 pr-1.5 transition-colors focus-within:border-[var(--text-muted)]">
        <textarea
          ref={box}
          id="feedback-text"
          autoFocus
          rows={2}
          aria-label="Message the lpm team"
          value={text}
          onChange={(event) => onText(event.target.value)}
          placeholder="What happened, what you'd like, or what you want to know…"
          className="min-w-0 flex-1 resize-none bg-transparent py-1.5 text-[13px] leading-normal text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />
        <button
          type="button"
          aria-label="Send"
          disabled={!text.trim()}
          onClick={onSend}
          className={`${BTN_PRIMARY_TONE} flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] disabled:cursor-default disabled:opacity-35`}
        >
          <ArrowUp size={16} strokeWidth={2.4} />
        </button>
      </div>
      <p className="mx-auto mt-1.5 max-w-[672px] text-[11px] text-[var(--text-muted)]">
        Nothing is posted until you open it on GitHub · {enterHint({ meta: true })} sends
      </p>
    </div>
  );
}

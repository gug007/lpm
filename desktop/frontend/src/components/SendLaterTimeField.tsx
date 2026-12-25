import type { KeyboardEvent } from "react";
import type { TypedTimeField } from "../hooks/useTypedTime";
import { enterHint } from "../shortcutHints";

interface SendLaterTimeFieldProps {
  typed: TypedTimeField;
  // Typing "reset" picks when the usage limit resets.
  offersReset: boolean;
  // Closed from the keyboard: focus goes back to the picker, so its keys keep working.
  onDone: () => void;
}

export const TIME_FIELD_ID = "send-later-when";
const NOTE_ID = "send-later-when-note";

// A time in words ("90m", "5pm", "tomorrow 9am"), for any moment the line and
// its flags don't offer.
export function SendLaterTimeField({ typed, offersReset, onDone }: SendLaterTimeFieldProps) {
  const { text, unreadable, change, close, leave } = typed;

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" && e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") close();
    else if (!leave()) return;
    onDone();
  };

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <input
        id={TIME_FIELD_ID}
        autoFocus
        aria-label="Type a time"
        aria-invalid={unreadable}
        aria-describedby={NOTE_ID}
        value={text ?? ""}
        onChange={(e) => change(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={leave}
        placeholder="2h, 90m, 5pm, tomorrow 9am…"
        spellCheck={false}
        className={`h-8 w-60 max-w-full rounded-lg border bg-[var(--bg-secondary)] px-2.5 text-[14px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] ${
          unreadable ? "border-[var(--accent-amber)]" : "border-[var(--accent-blue)]"
        }`}
      />
      <span
        id={NOTE_ID}
        aria-live="polite"
        className={`text-[10.5px] ${unreadable ? "text-[var(--accent-amber-text)]" : "text-[var(--text-muted)]"}`}
      >
        {unreadable
          ? "Can't read that time. Try tomorrow 9am"
          : `${enterHint()} to set${offersReset ? " · “reset” for when the limit resets" : ""}`}
      </span>
    </div>
  );
}

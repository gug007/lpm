import type { TypedTimeField } from "../hooks/useTypedTime";
import { clockLabel, countdownLabel, dayLabel } from "../sendLater/time";
import { SendLaterTimeField } from "./SendLaterTimeField";

interface SendLaterReadbackProps {
  at: number;
  now: number;
  typed: TypedTimeField;
  // Typing "reset" picks when the usage limit resets.
  offersReset?: boolean;
  // Typing ended: focus goes back to the picker, so its keys keep working.
  onDone: () => void;
}

// The chosen moment in words, large. Clicking the time turns it into a field to
// type one in.
export function SendLaterReadback({ at, now, typed, offersReset = false, onDone }: SendLaterReadbackProps) {
  if (typed.text !== null) return <SendLaterTimeField typed={typed} offersReset={offersReset} onDone={onDone} />;
  return (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 whitespace-nowrap">
      <span className="text-[16px] font-medium text-[var(--text-primary)]">{dayLabel(at, now)}</span>
      <button
        type="button"
        title="Type a time"
        onClick={typed.open}
        className="text-[16px] font-medium tabular-nums text-[var(--text-primary)] underline decoration-[var(--text-muted)] decoration-dashed underline-offset-4 outline-none transition-colors hover:decoration-[var(--accent-blue)] focus-visible:decoration-[var(--accent-blue)]"
      >
        {clockLabel(at)}
      </button>
      <span className="text-[12px] tabular-nums text-[var(--accent-blue-text)]">· {countdownLabel(at, now)}</span>
    </div>
  );
}

import { useState } from "react";
import { Moon } from "lucide-react";
import type { StayAwake } from "../hooks/useStayAwake";
import { CHOICE_CHIP, CHOICE_CHIP_OFF, CHOICE_CHIP_ON } from "./sendLaterFlags";

// Under Repeat: what the prompt needs of this machine at its time, with Keep
// awake until then. Once shown it keeps its place, so dragging the dot past a
// time it isn't said for doesn't move the line under the pointer.
export function SendLaterAwakeLine({ need, words, keep, setKeep }: StayAwake) {
  const [seen, setSeen] = useState(false);
  if (need && !seen) setSeen(true);
  if (!need && !seen) return null;
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 ${need ? "" : "invisible"}`}>
      <span className="flex min-w-0 flex-[1_1_200px] items-start gap-1.5 text-[11px] leading-snug text-[var(--text-muted)]">
        <Moon size={12} strokeWidth={1.75} className="mt-px shrink-0" aria-hidden />
        <span aria-live="polite">{words}</span>
      </span>
      {need === "hold" && (
        <button
          type="button"
          aria-pressed={keep}
          onClick={() => setKeep(!keep)}
          className={`${CHOICE_CHIP} outline-none focus-visible:border-[var(--accent-blue)] ${keep ? CHOICE_CHIP_ON : CHOICE_CHIP_OFF}`}
        >
          Keep awake until then
        </button>
      )}
    </div>
  );
}

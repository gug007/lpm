import { dayLabel, quickDays } from "../../todoDay";
import { TodoDayCalendar } from "./TodoDayCalendar";

export const DAY_CHOICES_WIDTH = 432;

interface TodoDayChoicesProps {
  // "YYYY-MM-DD", or "" for any day; null for several to-dos that differ.
  value: string | null;
  onPick: (day: string) => void;
}

// The days a to-do can wait for: any day, one of the usual ones, or one from
// the calendar.
export function TodoDayChoices({ value, onPick }: TodoDayChoicesProps) {
  const quick = [{ label: "Any day", day: "" }, ...quickDays()];
  // Tomorrow and Monday are one day on a Sunday; only the first shows as picked.
  const picked = quick.find((q) => q.day === value);
  return (
    <>
      <div className="flex w-[178px] shrink-0 flex-col gap-0.5 border-r border-[var(--border)] p-2">
        {quick.map((q) => (
          <button
            key={q.label}
            type="button"
            aria-pressed={q === picked}
            onClick={() => onPick(q.day)}
            className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-md px-2 py-1.5 text-left text-[12px] text-[var(--text-primary)] outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:bg-[var(--bg-hover)] ${
              q === picked ? "bg-[var(--bg-active)]" : ""
            }`}
          >
            {q.label}
            <span className="text-[11px] text-[var(--text-muted)]">{q.day && dayLabel(q.day, undefined, "short")}</span>
          </button>
        ))}
        <p className="mt-auto px-2 pb-1 pt-3 text-[11px] leading-snug text-[var(--text-muted)]">
          It waits in Later, then goes first in Up next.
        </p>
      </div>
      <div className="min-w-0 flex-1 p-2.5 pt-[9px]">
        <TodoDayCalendar value={value ?? ""} onPick={onPick} />
      </div>
    </>
  );
}

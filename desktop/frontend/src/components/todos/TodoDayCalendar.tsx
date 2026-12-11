import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { isoDate, parseIsoDate } from "../../jobsScheduleRules";
import { startOfDay } from "../../scheduleBoard";
import { calendarDays, longDayLabel, moveCursor } from "../../todoDay";
import { ICON_ACTION } from "../ui/buttons";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

interface TodoDayCalendarProps {
  value: string;
  onPick: (day: string) => void;
}

// A month to pick a day from, today or later: arrows move the day, Page Up and
// Page Down the month.
export function TodoDayCalendar({ value, onPick }: TodoDayCalendarProps) {
  const today = startOfDay(new Date());
  const [cursor, setCursor] = useState(() => parseIsoDate(value) ?? today);
  const [month, setMonth] = useState(cursor);
  const gridRef = useRef<HTMLDivElement>(null);
  const focusCursor = useRef(true);

  useEffect(() => {
    if (!focusCursor.current) return;
    focusCursor.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${isoDate(cursor)}"]`)?.focus();
  }, [cursor, month]);

  const onKeyDown = (e: KeyboardEvent) => {
    const next = moveCursor(cursor, e.key);
    if (!next) return;
    e.preventDefault();
    focusCursor.current = true;
    setCursor(next);
    setMonth(next);
  };
  const turn = (by: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + by, 1);
    setMonth(next);
    setCursor(next < today ? today : next);
  };
  const first = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth();

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between pl-2">
        <span aria-live="polite" className="text-[12px] font-semibold text-[var(--text-primary)]">
          {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </span>
        <span className="flex">
          <button type="button" onClick={() => turn(-1)} disabled={first} aria-label="Previous month" className={`${ICON_ACTION} disabled:opacity-30`}>
            <ChevronLeft size={14} />
          </button>
          <button type="button" onClick={() => turn(1)} aria-label="Next month" className={ICON_ACTION}>
            <ChevronRight size={14} />
          </button>
        </span>
      </div>
      <div ref={gridRef} onKeyDown={onKeyDown} className="grid grid-cols-7 gap-0.5">
        {WEEKDAYS.map((d, i) => (
          <span key={i} aria-hidden className="flex h-5 items-center justify-center text-[10px] text-[var(--text-muted)]">
            {d}
          </span>
        ))}
        {calendarDays(month).map((date) => {
          const day = isoDate(date);
          const picked = day === value;
          return (
            <button
              key={day}
              type="button"
              data-day={day}
              disabled={date < today}
              tabIndex={day === isoDate(cursor) ? 0 : -1}
              aria-pressed={picked}
              aria-current={date.getTime() === today.getTime() ? "date" : undefined}
              aria-label={longDayLabel(day)}
              onClick={() => onPick(day)}
              className={`relative flex h-7 items-center justify-center rounded-md text-[12px] tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] disabled:opacity-50 ${
                picked
                  ? "bg-[var(--text-primary)] font-semibold text-[var(--bg-primary)]"
                  : `enabled:hover:bg-[var(--bg-hover)] ${
                      date < today || date.getMonth() !== month.getMonth()
                        ? "text-[var(--text-muted)]"
                        : "text-[var(--text-primary)]"
                    }`
              }`}
            >
              {date.getDate()}
              {date.getTime() === today.getTime() && (
                <span aria-hidden className="absolute bottom-[3px] h-[3px] w-[3px] rounded-full bg-current" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

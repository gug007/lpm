import { useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronDown } from "lucide-react";
import { useAnchoredPanel } from "../../hooks/useAnchoredPanel";
import { useDismissOnEscape } from "../../hooks/useDismissOnEscape";
import { useOverlay } from "../../store/overlay";
import { isoDate } from "../../jobsScheduleRules";
import { dayLabel, quickDays } from "../../todoDay";
import { TodoDayCalendar } from "./TodoDayCalendar";
import { PLAIN_PICKER_CLASS } from "./todoPickerClass";

interface TodoDayPickerProps {
  // "YYYY-MM-DD", or "" for any day.
  value: string;
  onChange: (day: string) => void;
  // A calendar and the day alone, where no label or box sits around it.
  compact?: boolean;
  triggerClassName?: string;
}

const WIDTH = 432;

// The day a to-do waits for: any day, one of the usual ones, or one from the
// calendar.
export function TodoDayPicker({ value, onChange, compact = false, triggerClassName = "" }: TodoDayPickerProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { triggerRef, panelRef, style } = useAnchoredPanel<HTMLButtonElement, HTMLDivElement>({
    open,
    onClose: close,
    width: WIDTH,
    flip: true,
  });
  useOverlay(open);
  useDismissOnEscape(open, () => {
    close();
    triggerRef.current?.focus();
  });
  const pick = (day: string) => {
    close();
    triggerRef.current?.focus();
    if (day !== value) onChange(day);
  };
  const quick = [{ label: "Any day", day: "" }, ...quickDays()];
  // Tomorrow and Monday are one day on a Sunday; only the first shows as picked.
  const picked = quick.find((q) => q.day === value);
  const said = !value ? "Any day" : value === isoDate(new Date()) ? "Today" : dayLabel(value, undefined, "short");

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Next on ${said}`}
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 whitespace-nowrap rounded-md border bg-[var(--bg-primary)] py-1.5 pl-2.5 pr-2 text-xs text-[var(--text-primary)] outline-none transition-[border-color,box-shadow] duration-150 hover:border-[var(--text-muted)] focus-visible:border-[var(--accent-blue)] focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]/30 ${
          open ? "border-[var(--text-muted)]" : "border-[var(--border)]"
        } ${compact ? PLAIN_PICKER_CLASS : ""} ${triggerClassName}`}
      >
        {compact && <CalendarDays size={13} className="shrink-0" />}
        <span className="min-w-0 flex-1 truncate text-left">{said}</span>
        <ChevronDown
          size={13}
          className={`shrink-0 text-[var(--text-muted)] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open &&
        style &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Next on"
            style={style}
            className={`z-[130] flex overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl ${
              compact ? "mt-1" : ""
            }`}
          >
            <div className="flex w-[178px] shrink-0 flex-col gap-0.5 border-r border-[var(--border)] p-2">
              {quick.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  aria-pressed={q === picked}
                  onClick={() => pick(q.day)}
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
              <TodoDayCalendar value={value} onPick={pick} />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

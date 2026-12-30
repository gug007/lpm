import { useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronDown } from "lucide-react";
import { useAnchoredPanel } from "../../hooks/useAnchoredPanel";
import { useDismissOnEscape } from "../../hooks/useDismissOnEscape";
import { useOverlay } from "../../store/overlay";
import { isoDate } from "../../jobsScheduleRules";
import { dayLabel } from "../../todoDay";
import { DAY_CHOICES_WIDTH, TodoDayChoices } from "./TodoDayChoices";
import { PLAIN_PICKER_CLASS } from "./todoPickerClass";

interface TodoDayPickerProps {
  // "YYYY-MM-DD", or "" for any day.
  value: string;
  onChange: (day: string) => void;
  // A calendar and the day alone, where no label or box sits around it.
  compact?: boolean;
  triggerClassName?: string;
}

// The day a to-do waits for, picked from a panel under it.
export function TodoDayPicker({ value, onChange, compact = false, triggerClassName = "" }: TodoDayPickerProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { triggerRef, panelRef, style } = useAnchoredPanel<HTMLButtonElement, HTMLDivElement>({
    open,
    onClose: close,
    width: DAY_CHOICES_WIDTH,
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
            <TodoDayChoices value={value} onPick={pick} />
          </div>,
          document.body,
        )}
    </>
  );
}

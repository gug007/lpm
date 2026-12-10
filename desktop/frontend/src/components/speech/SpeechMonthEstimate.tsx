import { Calculator, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { draftListenHours, saveListenHours } from "../../hooks/useSpeechPricing";
import { saveSettings } from "../../store/settings";

// Where the slider stops: an hour apart where most people listen, wider past.
const STOPS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100];

const nearest = (hours: number) =>
  STOPS.reduce((best, h, i) => (Math.abs(h - hours) < Math.abs(STOPS[best] - hours) ? i : best), 0);

const hoursAMonth = (hours: number) => `${hours} ${hours === 1 ? "hour" : "hours"} a month`;

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-violet)]/40";

// Under the model table: "Estimate a month" opens a slider for how much speech
// you listen to, and every price in the table gains what that month costs.
// Focus follows the toggle: into the slider, and back to the link.
export function SpeechMonthEstimate({ hours }: { hours: number | null }) {
  const id = useId();
  const slider = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const toggled = useRef(false);
  const open = hours !== null;

  useEffect(() => {
    if (!toggled.current) return;
    toggled.current = false;
    (open ? slider : opener).current?.focus();
  }, [open]);

  const toggle = (next: boolean) => {
    toggled.current = true;
    void saveSettings({ speechMonthEstimate: next });
  };
  const save = () => void saveListenHours();

  const note = (
    <p className="text-[11px] text-[var(--text-muted)]">
      Prices assume about 900 characters a minute; your provider bills the real amount.
    </p>
  );

  if (!open) {
    return (
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <button
          ref={opener}
          type="button"
          aria-expanded={false}
          onClick={() => toggle(true)}
          className={`inline-flex items-center gap-1.5 rounded text-[11.5px] font-medium text-[var(--accent-violet-text)] hover:underline ${FOCUS}`}
        >
          <Calculator size={12} aria-hidden />
          Estimate a month
        </button>
        {note}
      </div>
    );
  }

  return (
    <div className="mt-2 flex flex-col gap-1.5">
      <div className="flex items-center gap-3 rounded-lg border border-[color-mix(in_srgb,var(--accent-violet)_30%,transparent)] bg-[color-mix(in_srgb,var(--accent-violet)_7%,transparent)] py-1.5 pr-1.5 pl-3">
        <label htmlFor={id} className="shrink-0 text-[12px] text-[var(--text-secondary)]">
          You listen about
        </label>
        <input
          ref={slider}
          id={id}
          type="range"
          min={0}
          max={STOPS.length - 1}
          step={1}
          value={nearest(hours)}
          aria-valuetext={hoursAMonth(hours)}
          onChange={(e) => draftListenHours(STOPS[Number(e.target.value)])}
          onPointerUp={save}
          onKeyUp={save}
          onBlur={save}
          className={`h-4 min-w-0 flex-1 cursor-pointer rounded accent-[var(--accent-violet)] ${FOCUS}`}
        />
        <span className="w-[7.5rem] shrink-0 text-right text-[12px] font-medium text-[var(--text-primary)] tabular-nums">
          {hoursAMonth(hours)}
        </span>
        <button
          type="button"
          aria-label="Hide the monthly estimate"
          title="Hide the monthly estimate"
          onClick={() => toggle(false)}
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${FOCUS}`}
        >
          <X size={12} strokeWidth={2.25} aria-hidden />
        </button>
      </div>
      {note}
    </div>
  );
}

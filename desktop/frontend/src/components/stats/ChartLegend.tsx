import { WEEKEND_SHADE, hatch } from "./chartHatch";

interface ChartLegendProps {
  /** The chart is one bar, with nothing to compare. */
  single: boolean;
  weekends: boolean;
  /** "16M / day", when the average line is drawn. */
  average?: string;
  /** A bar still being filled is striped. */
  soFar: boolean;
  /** What a click does, when bars can be clicked. */
  hint?: string;
}

export function ChartLegend({ single, weekends, average, soFar, hint }: ChartLegendProps) {
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 whitespace-nowrap pl-[52px] text-[11px] text-[var(--text-muted)]">
      {single ? (
        <span>Single day — pick a longer range for trends</span>
      ) : (
        <>
          {weekends && (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[2px]" style={{ backgroundColor: WEEKEND_SHADE }} />
              weekend
            </span>
          )}
          {average && (
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 border-t border-dashed border-[var(--text-secondary)]" />
              average {average}
            </span>
          )}
          {soFar && (
            <span className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ background: hatch("var(--text-muted)") }}
              />
              so far
            </span>
          )}
          {hint && <span className="ml-auto">{hint}</span>}
        </>
      )}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import {
  type ChartMode,
  type ProviderFilter,
  axisMax,
  barAmounts,
  formatAmount,
  nearestIndex,
  niceTicks,
  stackSegments,
} from "./chartScale";
import type { ChartBucket, Grain } from "./chartBuckets";
import { axisLabels, bucketLabel, peakIndex, peakLabel } from "./chartAxis";
import { isWeekend } from "./statsDates";
import type { DayRange } from "./statsScope";
import { WEEKEND_SHADE } from "./chartHatch";
import { ChartBar } from "./ChartBar";
import { ChartLegend } from "./ChartLegend";
import { ChartTooltip } from "./ChartTooltip";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

const PIN = "color-mix(in srgb, var(--accent-blue) 16%, transparent)";

function barWidthFor(count: number): number | undefined {
  if (count === 1) return 48;
  if (count <= 7) return 32;
  if (count <= 14) return 22;
  return count <= 31 ? 14 : undefined;
}

// Keeps a label inside the plot when its bar sits at an edge.
function edgeShift(fraction: number): string {
  if (fraction < 0.08) return "translateX(0)";
  if (fraction > 0.92) return "translateX(-100%)";
  return "translateX(-50%)";
}

interface ChartBarsProps {
  buckets: ChartBucket[];
  grain: Grain;
  mode: ChartMode;
  filter: ProviderFilter;
  pinned: DayRange | null;
  /** Absent for hours: the page can't be narrowed to one. */
  onPin?: (range: DayRange, extend: boolean) => void;
}

export function ChartBars({ buckets, grain, mode, filter, pinned, onPin }: ChartBarsProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [cursor, setCursor] = useState<number | null>(null);
  const [drawn, setDrawn] = useState(reducedMotion);
  const plotRef = useRef<HTMLDivElement>(null);
  const count = buckets.length;

  useEffect(() => {
    if (reducedMotion) {
      setDrawn(true);
      return;
    }
    setDrawn(false);
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, [reducedMotion]);

  useEffect(() => setCursor(null), [count, grain]);

  const amounts = useMemo(() => buckets.map((b) => barAmounts(b, mode)), [buckets, mode]);
  const totals = useMemo(() => amounts.map((bar) => bar.claude + bar.codex), [amounts]);
  const total = useMemo(() => totals.reduce((sum, bar) => sum + bar, 0), [totals]);
  const maxValue = useMemo(() => axisMax(Math.max(0, ...totals), mode), [totals, mode]);
  const ticks = useMemo(() => niceTicks(maxValue, mode), [maxValue, mode]);
  const labels = useMemo(() => axisLabels(buckets, grain), [buckets, grain]);
  const peak = useMemo(() => peakIndex(totals), [totals]);
  const pinnedIndexes = buckets.flatMap((bucket, index) =>
    pinned && bucket.end >= pinned.from && bucket.date <= pinned.to ? [index] : [],
  );
  const barWidth = barWidthFor(count);
  const gutter = count > 90 ? 0.5 : count > 45 ? 1 : 2;
  // Hours to come can't be pointed at, and would only drag an average down.
  const reach = buckets.filter((bucket) => !bucket.ahead).length;
  const marksPeak = mode !== "share" && count > 1 && total > 0;
  const trends = marksPeak && grain !== "hour";
  const average = total / Math.max(1, count);
  const weekends = grain === "day" && count > 1 && buckets.some((b) => isWeekend(b.date));

  const indexAt = (clientX: number) => {
    const element = plotRef.current;
    if (!element || count === 0) return null;
    const rect = element.getBoundingClientRect();
    const index = nearestIndex(clientX, rect.left, rect.width, count);
    return index < reach ? index : null;
  };

  const pin = (index: number, extend: boolean) => {
    const bucket = buckets[index];
    if (bucket) onPin?.({ from: bucket.date, to: bucket.end }, extend);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (reach === 0) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setCursor((current) => Math.min(reach - 1, (current ?? -1) + 1));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setCursor((current) => Math.max(0, (current ?? reach) - 1));
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pin(cursor ?? reach - 1, event.shiftKey);
    } else if (event.key === "Escape") {
      setCursor(null);
    }
  };

  const active = cursor !== null ? buckets[cursor] : null;
  const centerFraction = cursor !== null ? (cursor + 0.5) / count : 0;
  const peakFraction = peak !== null ? (peak + 0.5) / count : 0;

  return (
    <>
      <div className="mt-4 flex min-h-[140px] flex-1 gap-2 @min-[800px]/stats:min-h-[200px]">
        <div className="relative w-11 shrink-0">
          {ticks.map((tick) => (
            <span
              key={tick.frac}
              className="absolute right-0 -translate-y-1/2 text-[11px] tabular-nums text-[var(--text-muted)]"
              style={{ top: `${(1 - tick.frac) * 100}%` }}
            >
              {tick.label}
            </span>
          ))}
        </div>

        <div
          ref={plotRef}
          tabIndex={0}
          role="group"
          aria-label={
            onPin
              ? "Token usage over time. Arrow keys move, Enter focuses the page on a bar."
              : "Token usage over time. Arrow keys move."
          }
          onMouseMove={(event) => setCursor(indexAt(event.clientX))}
          onMouseLeave={() => setCursor(null)}
          onMouseDown={(event) => event.shiftKey && event.preventDefault()}
          onClick={(event) => {
            const index = indexAt(event.clientX);
            if (index !== null) pin(index, event.shiftKey);
          }}
          onKeyDown={onKeyDown}
          className={`relative flex-1 rounded-md outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)]/50 ${
            onPin ? "cursor-pointer" : ""
          }`}
        >
          {ticks.map((tick) => (
            <div
              key={tick.frac}
              className={`absolute inset-x-0 border-t ${
                tick.frac === 0 ? "border-[var(--border)]" : "border-[var(--border)]/50"
              }`}
              style={{ top: `${(1 - tick.frac) * 100}%` }}
            />
          ))}

          {pinnedIndexes.length > 0 && (
            <div
              className="absolute inset-y-0 rounded-sm"
              style={{
                left: `${(pinnedIndexes[0] / count) * 100}%`,
                width: `${(pinnedIndexes.length / count) * 100}%`,
                backgroundColor: PIN,
              }}
            />
          )}

          {cursor !== null && (
            <div
              className="absolute inset-y-0 bg-[var(--bg-hover)]"
              style={{ left: `${(cursor / count) * 100}%`, width: `${100 / count}%` }}
            />
          )}

          <div className="absolute inset-0 flex items-end overflow-hidden">
            {buckets.map((bucket, index) => {
              const dimmed = pinned
                ? !pinnedIndexes.includes(index)
                : cursor !== null && cursor !== index;
              return (
                <div
                  key={bucket.date}
                  className="flex h-full min-w-0 flex-1 flex-col justify-end"
                  style={{
                    paddingInline: gutter,
                    backgroundColor: weekends && isWeekend(bucket.date) ? WEEKEND_SHADE : undefined,
                  }}
                >
                  <div
                    className="mx-auto flex h-full w-full flex-col justify-end"
                    style={{
                      maxWidth: barWidth,
                      opacity: dimmed ? (pinned ? 0.35 : 0.55) : 1,
                      transform: drawn ? "scaleY(1)" : "scaleY(0)",
                      transformOrigin: "bottom",
                      transition: reducedMotion
                        ? "none"
                        : `transform 240ms ease-out ${Math.min(index * 8, 240)}ms, opacity 120ms ease-out`,
                    }}
                  >
                    {!bucket.ahead && (
                      <ChartBar
                        parts={stackSegments(amounts[index], mode, maxValue)}
                        partial={bucket.partial}
                        gap={count > 90 ? 1 : 2}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {trends && (
            <div
              className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--text-secondary)]/70"
              style={{ top: `${(1 - average / maxValue) * 100}%` }}
            />
          )}

          {marksPeak && peak !== null && cursor === null && (
            <span
              className="pointer-events-none absolute whitespace-nowrap rounded bg-[var(--bg-active)] px-1.5 py-px text-[11px] font-medium tabular-nums text-[var(--text-primary)]"
              style={{
                left: `${peakFraction * 100}%`,
                top: `max(0px, calc(${(1 - totals[peak] / maxValue) * 100}% - 20px))`,
                transform: `translateX(${-peakFraction * 100}%)`,
              }}
            >
              peak {formatAmount(totals[peak], mode)} · {peakLabel(buckets[peak], grain)}
            </span>
          )}

          {cursor !== null && (
            <div
              className="absolute inset-y-0 w-px bg-[var(--text-muted)]"
              style={{ left: `${centerFraction * 100}%` }}
            />
          )}

          {active && (
            <ChartTooltip
              bucket={active}
              title={`${bucketLabel(active, grain)}${active.partial ? " · so far" : ""}`}
              filter={filter}
              centerFraction={centerFraction}
              reducedMotion={reducedMotion}
            />
          )}
        </div>
      </div>

      <div className="mt-1.5 flex gap-2">
        <div className="w-11 shrink-0" />
        <div className="relative h-4 flex-1 text-[11px] text-[var(--text-muted)]">
          {labels.map((label) => {
            const fraction = (label.index + 0.5) / count;
            return (
              <span
                key={label.index}
                className="absolute whitespace-nowrap"
                style={{ left: `${fraction * 100}%`, transform: edgeShift(fraction) }}
              >
                {label.label}
              </span>
            );
          })}
        </div>
      </div>

      <ChartLegend
        single={count === 1}
        weekends={weekends}
        average={trends ? `${formatAmount(average, mode)} / ${grain}` : undefined}
        soFar={buckets.some((bucket) => bucket.partial)}
        hint={
          onPin &&
          (pinned ? "Shift-click to stretch · Esc to clear" : "Click a bar to focus the page on it")
        }
      />
    </>
  );
}

import { Bell, BellRing } from "lucide-react";
import type { LimitWindow } from "../hooks/useAgentLimits";
import {
  computePace,
  durationShort,
  paceFill,
  paceLabel,
  resetAbsolute,
  resetText,
  runsOutIn,
} from "./stats/limitsFormat";
import { EvenPace } from "./EvenPace";
import { PaceTick } from "./PaceTick";
import { usePrefersReducedMotion } from "./stats/usePrefersReducedMotion";

interface UsageMeterProps {
  label: string;
  win: LimitWindow | undefined;
  windowMs: number;
  now: number;
  stale: boolean;
  /** Half-height bar, for the second meter of a stacked card — the sidebar's thin lower lane. */
  thin?: boolean;
  /** The reset reminder's bell, where the window offers one (limitReminders.ts). */
  reminder?: { set: boolean; onToggle: () => void };
}

function verdictColor(verdict: string | undefined): string {
  if (verdict === "exhausted") return "text-[var(--accent-red-text)]";
  if (verdict === "over") return "text-[var(--accent-amber-text)]";
  if (verdict === "under") return "text-[var(--accent-green-text)]";
  return "text-[var(--text-muted)]";
}

export function UsageMeter({
  label,
  win,
  windowMs,
  now,
  stale,
  thin = false,
  reminder,
}: UsageMeterProps) {
  const reducedMotion = usePrefersReducedMotion();
  const pace = computePace(win, windowMs, now);
  const expired = pace?.expired ?? false;
  // Past its reset the last reading describes a window that no longer exists, so
  // it is shown as absent rather than as a number the user might still act on.
  const hasData = !!win && !expired;

  const raw = win && Number.isFinite(win.usedPercent) ? win.usedPercent : 0;
  const barPct = Math.max(0, Math.min(100, raw));
  const shown = Math.round(Math.max(0, raw));

  const verdict = expired ? "window reset · awaiting new data" : paceLabel(pace);
  const resetLine =
    hasData && win.resetsAt > 0
      ? `${resetText(win.resetsAt, now)} · ${resetAbsolute(win.resetsAt)}${
          reminder?.set ? " · reminder set" : ""
        }`
      : "";
  const outIn = hasData ? runsOutIn(pace) : null;
  const runsOut = outIn === null ? "" : `runs out in ~${durationShort(outIn)}, before reset`;
  const showTick = hasData && !!pace;
  const elapsed = pace ? Math.round(pace.elapsedPercent) : 0;

  const valueText = hasData
    ? [
        `${shown}% used`,
        verdict,
        showTick ? `${elapsed}% of the window elapsed` : "",
        resetText(win.resetsAt, now),
        runsOut,
      ]
        .filter(Boolean)
        .join(", ")
    : expired
      ? "window reset, awaiting new data"
      : "no data yet";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-[0.13em] text-[var(--text-muted)]">
          {label}
        </span>
        {showTick && <EvenPace percent={elapsed} dim={stale} />}
        {reminder && hasData && (
          <button
            type="button"
            onClick={reminder.onToggle}
            aria-pressed={reminder.set}
            aria-label={`Remind me when the ${label.toLowerCase()} limit resets`}
            title={
              reminder.set
                ? `You'll get a reminder at ${resetAbsolute(win.resetsAt)}`
                : "Remind me when this limit resets"
            }
            className={`-my-1 flex h-6 w-6 items-center justify-center rounded-md transition-colors duration-[120ms] hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)] ${
              reminder.set
                ? "text-[var(--accent-amber-text)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            {reminder.set ? <BellRing size={13} /> : <Bell size={13} />}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span
          className={`text-2xl font-semibold leading-none tracking-tight tabular-nums ${
            hasData && !stale ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"
          }`}
        >
          {hasData ? shown : "—"}
        </span>
        {hasData && <span className="text-sm leading-none text-[var(--text-muted)]">%</span>}
        {verdict && (
          <span
            className={`text-[11px] leading-none ${
              expired ? "text-[var(--text-muted)]" : verdictColor(pace?.verdict)
            }`}
          >
            {verdict}
          </span>
        )}
      </div>

      <div
        role="meter"
        aria-label={`${label} window usage`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={hasData ? Math.min(100, shown) : 0}
        aria-valuetext={valueText}
        title={showTick ? `${elapsed}% of the window has elapsed` : undefined}
        className="relative w-full"
      >
        <div className={`${thin ? "h-[3px]" : "h-1.5"} w-full overflow-hidden rounded-full bg-[var(--bg-active)]`}>
          <div
            className="h-full rounded-full"
            style={{
              width: `${hasData ? barPct : 0}%`,
              background: paceFill(hasData ? barPct : 0, showTick ? pace.elapsedPercent : null),
              opacity: stale ? 0.4 : 1,
              transition: reducedMotion ? "none" : "width 700ms ease-out",
            }}
          />
        </div>
        {showTick && <PaceTick at={pace.elapsedPercent / 100} dim={stale} />}
      </div>

      <div className="flex min-h-[14px] flex-col gap-0.5">
        <span className="truncate text-[11px] tabular-nums text-[var(--text-muted)]">
          {resetLine}
        </span>
        {runsOut && (
          <span className="truncate text-[11px] tabular-nums text-[var(--accent-amber-text)]">
            {runsOut}
          </span>
        )}
      </div>
    </div>
  );
}

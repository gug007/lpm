import { blockedUntil } from "./accountLimit";
import {
  FIVE_HOUR_MS,
  USAGE_FILL,
  WEEKLY_MS,
  computePace,
  durationShort,
  fmtPct,
  resetDurationShort,
  runsOutIn,
} from "./components/stats/limitsFormat";
import type { LimitWindow, ProviderLimits } from "./hooks/useAgentLimits";

export type UsageWindowChoice = "fiveHour" | "weekly" | "higher";

/** One window as a lane of a row's track. */
export interface UsageLane {
  fraction: number;
  fill: string;
}

/** Past its reset a reading describes a window that no longer exists; the full
 *  card renders those as absent, and a sidebar row must not read as live. */
function live(win: LimitWindow | undefined, now: number): LimitWindow | undefined {
  if (!win) return undefined;
  return win.resetsAt > 0 && win.resetsAt * 1000 <= now ? undefined : win;
}

export function liveWindows(data: ProviderLimits | undefined, now: number) {
  return { fiveHour: data?.noFiveHour ? undefined : live(data?.fiveHour, now), weekly: live(data?.weekly, now) };
}

/** Where the bar draws its pace tick (0–1), or null without a window clock. */
function paceTick(win: LimitWindow | undefined, windowMs: number, now: number): number | null {
  const pace = computePace(win, windowMs, now);
  return pace ? pace.elapsedPercent / 100 : null;
}

interface Window {
  win?: LimitWindow;
  windowLabel: string;
  windowShort: string;
  windowMs: number;
}

export interface PickedWindow extends Window {
  /** The other window, for the row's lower lane; none for a plan without a
   *  5-hour window. */
  other: Window | null;
  /** How long the picked window has left when it runs out before its reset. */
  outIn: number | null;
}

export interface PickOptions {
  /** Keeps to the chosen window when another is used up. */
  asChosen?: boolean;
  /** Lets a window that will run out before its reset go before the chosen one. */
  warns?: boolean;
}

// Below this a fast start is just a start: it says little about where the window
// ends up.
const WARN_FROM_PERCENT = 60;

function timeLeft({ win, windowMs }: Window, now: number): number | null {
  return win && win.usedPercent > WARN_FROM_PERCENT ? runsOutIn(computePace(win, windowMs, now)) : null;
}

/** The window the row's numbers are about. A used-up one goes before the chosen
 *  one, the one that lasts longer when both are; then one that is about to run
 *  out, the sooner of two. */
export function pickWindow(
  data: ProviderLimits | undefined,
  choice: UsageWindowChoice,
  now: number,
  { asChosen = false, warns = false }: PickOptions = {},
): PickedWindow {
  const { fiveHour, weekly } = liveWindows(data, now);
  const five: Window = {
    win: fiveHour,
    windowLabel: "5-hour",
    windowShort: "5h",
    windowMs: FIVE_HOUR_MS,
  };
  const week: Window = {
    win: weekly,
    windowLabel: "weekly",
    windowShort: "",
    windowMs: WEEKLY_MS,
  };
  const left = { five: warns ? timeLeft(five, now) : null, week: warns ? timeLeft(week, now) : null };
  const fiveFirst: PickedWindow = { ...five, other: week, outIn: left.five };
  const weekFirst: PickedWindow = { ...week, other: five, outIn: left.week };
  if (data?.noFiveHour) return { ...weekFirst, other: null };
  const wait = { five: blockedUntil(five.win), week: blockedUntil(week.win) };
  if (!asChosen && (wait.five || wait.week)) return wait.five > wait.week ? fiveFirst : weekFirst;
  if (left.five !== null || left.week !== null) {
    return (left.five ?? Infinity) < (left.week ?? Infinity) ? fiveFirst : weekFirst;
  }
  if (choice === "weekly") return week.win ? weekFirst : fiveFirst;
  if (choice === "higher" && five.win && week.win) {
    return week.win.usedPercent > five.win.usedPercent ? weekFirst : fiveFirst;
  }
  return five.win ? fiveFirst : weekFirst;
}

export function laneFor(win: LimitWindow | undefined): UsageLane {
  return win ? { fraction: usedFraction(win), fill: USAGE_FILL } : { fraction: 0, fill: "" };
}

/** A window in numbers and bars, the same in a sidebar row and an account menu. */
export interface WindowView {
  /** Bar colour: the calm limit tint when a window is known, the tool's own
   *  colour when the row is only reporting what it spent. */
  fill: string;
  fraction: number;
  /** How far through its window the clock is (0–1), where the bar draws its
   *  pace tick; null with no window. */
  pace: number | null;
  /** Trailing line: when the window resets, or runs out before it does; the
   *  day's spend when no window has been reported for that tool yet, or a dash
   *  for an account that is idle. */
  detail: string;
  /** How much of the window is gone, empty for a row with no window. */
  percentText: string;
  /** All of the window is gone: nothing goes through until it resets. */
  reached: boolean;
  /** `detail` is when it runs out, ahead of its reset. */
  runsOut: boolean;
  /** "5h" beside the reset when the numbers are about the 5-hour window;
   *  empty for the weekly one, which needs no label. */
  windowShort: string;
  /** The other window, drawn as the thin lane under the row's own; null for a
   *  row that only reports the day's spend, or whose plan has no 5-hour window,
   *  and draws a single bar. */
  lane: UsageLane | null;
}

export function windowView(win: LimitWindow, row: PickedWindow, now: number): WindowView {
  return {
    ...laneFor(win),
    pace: paceTick(win, row.windowMs, now),
    lane: row.other && laneFor(row.other.win),
    percentText: fmtPct(win.usedPercent),
    reached: blockedUntil(win) > 0,
    runsOut: row.outIn !== null,
    // Just the duration — "resets in" costs half the row and the hover card
    // spells it out anyway.
    detail: row.outIn === null ? resetDurationShort(win.resetsAt, now) : `~${durationShort(row.outIn)}`,
    windowShort: row.windowShort,
  };
}

function usedFraction(win: LimitWindow): number {
  return Math.max(0, Math.min(100, win.usedPercent)) / 100;
}

import { formatDuration } from "./jobsFormat";
import type { PrCheck, UsualCheckTime } from "./types";

type Named = Pick<PrCheck, "workflow" | "name">;

export const checkKey = ({ workflow, name }: Named) => `${workflow}/${name}`;

export function usualTimes(times: UsualCheckTime[]): Map<string, number> {
  return new Map(times.map((time) => [checkKey(time), time.seconds]));
}

const secondsBetween = (from: string, to: number) => Math.max(0, Math.floor((to - Date.parse(from)) / 1000));

/** "25s", "2m", "1h 5m": near enough for how long something usually takes. */
export function roughDuration(seconds: number): string {
  if (seconds < 60) return `${Math.min(55, Math.max(5, Math.round(seconds / 5) * 5))}s`;
  return formatDuration(Math.round(seconds / 60) * 60);
}

/** How a check stands in time: "1m 20s, usually 2m" while it runs, "Passed in
 *  22s" after. Empty when its host doesn't say. */
export function checkTimeText(check: PrCheck, now: number, usual?: number): string {
  const { state, startedAt, completedAt } = check;
  if (state === "skipped") return "Skipped";
  if (state === "pending") {
    if (!startedAt) return "Waiting";
    const elapsed = formatDuration(secondsBetween(startedAt, now));
    return usual ? `${elapsed}, usually ${roughDuration(usual)}` : elapsed;
  }
  if (!startedAt || !completedAt) return "";
  const took = formatDuration(secondsBetween(startedAt, Date.parse(completedAt)));
  return state === "pass" ? `Passed in ${took}` : `Failed after ${took}`;
}

// A check past its usual time is still running, so its bar never quite fills.
const FULLEST = 0.95;

/** How far along a running check is against its usual time, 0 to 1. */
export function checkProgress(check: PrCheck, now: number, usual?: number): number | null {
  if (check.state !== "pending" || !check.startedAt || !usual) return null;
  return Math.min(FULLEST, secondsBetween(check.startedAt, now) / usual);
}

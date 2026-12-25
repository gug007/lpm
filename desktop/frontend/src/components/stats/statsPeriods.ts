import type { AgentUsageStats } from "../../types";

export const PERIODS = [
  { days: 1, label: "Today" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 0, label: "All time" },
] as const;

/** The shortest period reaching further back than an empty one of `days` that
 *  has usage in it, or null when there is none at all. `before` is what the
 *  period just before it used, when known: the next one up always covers that. */
export async function periodWithUsage(
  days: number,
  before: number | undefined,
  read: (days: number) => Promise<Pick<AgentUsageStats, "totals" | "previous">>,
): Promise<number | null> {
  const longer = PERIODS.slice(PERIODS.findIndex((period) => period.days === days) + 1);
  let earlier = before ?? 0;
  for (const next of longer) {
    if (earlier > 0) return next.days;
    const stats = await read(next.days);
    if (stats.totals.totalTokens > 0) return next.days;
    earlier = stats.previous?.totals.totalTokens ?? 0;
  }
  return null;
}

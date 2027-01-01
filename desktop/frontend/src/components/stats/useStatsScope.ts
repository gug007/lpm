import { useCallback, useMemo, useState } from "react";
import type { AgentUsageStats } from "../../types";
import { shortUsageDate } from "../../agentUsageFormat";
import { calendarDays } from "./chartBuckets";
import { addDays, daysBetween, localDate, rangeLabel } from "./statsDates";
import type { StatsTool } from "./usageFold";
import {
  type DayRange,
  NO_SCOPE,
  type StatsScope,
  inRange,
  nextRange,
  fallbackProjects,
  projectDaily,
  scopeStats,
  toolDaily,
} from "./statsScope";

function periodWhere(days: number): string {
  if (days === 1) return "today";
  if (days === 0) return "yet";
  return `in the last ${days} days`;
}

/** The Stats page narrowed to a pinned span of days, a focused project and one agent. */
export function useStatsScope(stats: AgentUsageStats | null, days: number) {
  const [scope, setScope] = useState<StatsScope>(NO_SCOPE);
  const { range, project, tool } = scope;
  const today = localDate();

  const periodDays = useMemo(
    () => (stats ? toolDaily(calendarDays(stats.daily, days, today), tool) : []),
    [stats, days, today, tool],
  );
  const chartDaily = useMemo(
    () => projectDaily(periodDays, project, stats?.copies),
    [periodDays, project, stats],
  );
  const chartHours = useMemo(
    () => stats?.hours && projectDaily(toolDaily(stats.hours, tool), project, stats.copies),
    [stats, project, tool],
  );
  const tileDays = useMemo(
    () => (range ? chartDaily.filter((day) => inRange(day.date, range)) : chartDaily),
    [chartDaily, range],
  );
  const rangeDays = useMemo(() => {
    const daily = stats?.daily ?? [];
    return toolDaily(range ? daily.filter((day) => inRange(day.date, range)) : daily, tool);
  }, [stats, range, tool]);
  const projectRows = useMemo(() => (stats ? fallbackProjects(stats, tool) : []), [stats, tool]);
  const scoped = useMemo(() => (stats ? scopeStats(stats, scope) : null), [stats, scope]);

  const pin = useCallback(
    (picked: DayRange, extend: boolean) =>
      setScope((current) => ({ ...current, range: nextRange(current.range, picked, extend) })),
    [],
  );
  const focusProject = useCallback(
    (name: string | null) => setScope((current) => ({ ...current, project: name })),
    [],
  );
  const showTool = useCallback(
    (only: StatsTool | null) => setScope((current) => ({ ...current, tool: only })),
    [],
  );
  const clearRange = useCallback(() => setScope((current) => ({ ...current, range: null })), []);
  const reset = useCallback(() => setScope(NO_SCOPE), []);
  // Esc steps back out: the pinned days first, then the hidden agent, then the project.
  const stepBack = useCallback(() => {
    if (!range && !project && !tool) return false;
    setScope((current) => {
      if (current.range) return { ...current, range: null };
      return current.tool ? { ...current, tool: null } : NO_SCOPE;
    });
    return true;
  }, [range, project, tool]);

  const singleDay = range && range.from === range.to ? range.from : null;
  const previousFrom = addDays(today, -(2 * days - 1));
  return {
    scope,
    scoped,
    periodDays,
    chartDaily,
    chartHours,
    tileDays,
    rangeDays,
    projectRows,
    pin,
    focusProject,
    showTool,
    clearRange,
    reset,
    stepBack,
    rangeText: range ? rangeLabel(range.from, range.to) : null,
    tileDayCount: range ? daysBetween(range.from, range.to) + 1 : days,
    singleDayCaption:
      singleDay && singleDay !== today ? `on ${shortUsageDate(singleDay)}` : undefined,
    emptyLabel: range
      ? `${singleDay ? "on" : "in"} ${rangeLabel(range.from, range.to)}`
      : periodWhere(days),
    changeLabel:
      stats?.previous && !range && !tool && days > 0
        ? `vs ${rangeLabel(previousFrom, addDays(today, -days))}`
        : undefined,
  };
}

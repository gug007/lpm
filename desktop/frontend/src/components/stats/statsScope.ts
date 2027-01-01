import type { AgentUsageStats, DailyUsage, UsageBreakdown } from "../../types";
import { providerMeta } from "./statsDerive";
import {
  type StatsTool,
  addTokens,
  emptyTokens,
  foldDays,
  modelsTotal,
  onlyProjects,
  onlyTool,
} from "./usageFold";
import { addDays, dayStartMs } from "./statsDates";
import { type Copies, countsToward } from "./statsGroups";

export interface DayRange {
  from: string;
  to: string;
}

/** What the Stats page is narrowed to, in any combination: a span of days, a
 *  project with its copies (or one copy, or the removed projects), and the one
 *  agent left on while the other is hidden. */
export interface StatsScope {
  range: DayRange | null;
  project: string | null;
  tool: StatsTool | null;
}

export const NO_SCOPE: StatsScope = { range: null, project: null, tool: null };

export function inRange(date: string, range: DayRange): boolean {
  return date >= range.from && date <= range.to;
}

/** A click pins a span, clicking it again unpins it; with Shift it stretches the pin. */
export function nextRange(
  current: DayRange | null,
  picked: DayRange,
  extend: boolean,
): DayRange | null {
  if (extend && current) {
    return {
      from: picked.from < current.from ? picked.from : current.from,
      to: picked.to > current.to ? picked.to : current.to,
    };
  }
  return current?.from === picked.from && current.to === picked.to ? null : picked;
}

export function toolDaily(daily: DailyUsage[], tool: StatsTool | null): DailyUsage[] {
  return tool ? daily.map((day) => onlyTool(day, tool)) : daily;
}

export function projectDaily(
  daily: DailyUsage[],
  project: string | null,
  copies?: Copies,
): DailyUsage[] {
  if (!project) return daily;
  return daily.map((day) => onlyProjects(day, (name) => countsToward(project, name, copies)));
}

function byTokens(a: UsageBreakdown, b: UsageBreakdown): number {
  return b.tokens.totalTokens - a.tokens.totalTokens || a.label.localeCompare(b.label);
}

function rowFor(rows: Map<string, UsageBreakdown>, key: string, label: string): UsageBreakdown {
  let row = rows.get(key);
  if (!row) {
    row = { key, label, sessions: 0, tokens: emptyTokens() };
    rows.set(key, row);
  }
  return row;
}

function finish(rows: Map<string, UsageBreakdown>): UsageBreakdown[] {
  return [...rows.values()].filter((row) => row.tokens.totalTokens > 0).sort(byTokens);
}

function providerRows(folded: DailyUsage): UsageBreakdown[] {
  const rows = new Map<string, UsageBreakdown>();
  for (const model of folded.models) {
    addTokens(
      rowFor(rows, model.provider, providerMeta(model.provider).label).tokens,
      model.tokens,
    );
  }
  for (const row of folded.projects ?? []) {
    rowFor(rows, row.provider, providerMeta(row.provider).label).sessions += row.sessions;
  }
  return finish(rows);
}

function projectRows(folded: DailyUsage): UsageBreakdown[] {
  const rows = new Map<string, UsageBreakdown>();
  for (const row of folded.projects ?? []) {
    const project = rowFor(rows, row.project, row.project);
    project.sessions += row.sessions;
    addTokens(project.tokens, modelsTotal(row.models));
  }
  return finish(rows);
}

/** The project rows to use when an older computer sends none per day. Its own
 *  add both agents up, so for one of them its listed sessions are counted. */
export function fallbackProjects(stats: AgentUsageStats, tool: StatsTool | null): UsageBreakdown[] {
  if (!tool) return stats.projects;
  const rows = new Map<string, UsageBreakdown>();
  for (const session of stats.recentSessions) {
    if (session.provider !== tool) continue;
    const project = rowFor(rows, session.project, session.project);
    project.sessions += 1;
    addTokens(project.tokens, session.tokens);
  }
  return finish(rows);
}

export function scopeStats(stats: AgentUsageStats, scope: StatsScope): AgentUsageStats {
  const { range, project, tool } = scope;
  if (!range && !project && !tool) return stats;
  const days = range ? stats.daily.filter((day) => inRange(day.date, range)) : stats.daily;
  const picked = projectDaily(toolDaily(days, tool), project, stats.copies);
  const folded = foldDays(picked);
  const from = range ? dayStartMs(range.from) : -Infinity;
  const until = range ? dayStartMs(addDays(range.to, 1)) : Infinity;
  const recentSessions = stats.recentSessions.filter(
    (session) =>
      (!project || countsToward(project, session.project, stats.copies)) &&
      (!tool || session.provider === tool) &&
      session.lastAt >= from &&
      session.startedAt < until,
  );
  // An older computer sends no per-project days: count its listed sessions instead.
  const complete = picked.every((day) => day.totalTokens === 0 || (day.projects?.length ?? 0) > 0);
  const sessions = complete
    ? (folded.projects ?? []).reduce((sum, row) => sum + row.sessions, 0)
    : recentSessions.length;
  const models: UsageBreakdown[] = folded.models
    .map((model) => ({
      key: model.model,
      label: model.model,
      sessions: 0,
      tokens: model.tokens,
      provider: model.provider,
      fast: model.fast,
      longContext: model.longContext,
    }))
    .sort(byTokens);
  return {
    ...stats,
    sessions,
    totals: modelsTotal(folded.models),
    providers: providerRows(folded),
    projects: projectRows(folded),
    models,
    daily: picked,
    recentSessions,
    previous: range || tool ? undefined : stats.previous,
  };
}

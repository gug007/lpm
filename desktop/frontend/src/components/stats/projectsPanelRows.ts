import type { DailyUsage, PreviousUsage, UsageBreakdown } from "../../types";
import { estimateDailyCost } from "./statsCost";
import type { ChartBucket } from "./chartBuckets";
import { type Copies, groupOf } from "./statsGroups";
import { foldDays, modelsTotal } from "./usageFold";

export interface ProjectPanelRow {
  key: string;
  tokens: number;
  sessions: number;
  /** Of every project's tokens together. */
  share: number;
  cost: number | null;
  /** Against the period before: a fraction, "new" when it had none, null when unknown. */
  change: number | "new" | null;
  spark: number[];
  /** What was added to it: the project's copies, or the removed projects. */
  copies: ProjectPanelRow[];
}

export type ProjectSortKey = "tokens" | "cost" | "change" | "name";

const SPARK_POINTS = 30;

/** Tokens by project, and by the row each project is added to. */
interface Sums {
  own: Map<string, number>;
  grouped: Map<string, number>;
}

function sumsOf(used: { project: string; tokens: number }[], copies?: Copies): Sums {
  const sums: Sums = { own: new Map(), grouped: new Map() };
  const count = (into: Map<string, number>, key: string, tokens: number) =>
    into.set(key, (into.get(key) ?? 0) + tokens);
  for (const { project, tokens } of used) {
    count(sums.own, project, tokens);
    count(sums.grouped, groupOf(project, copies), tokens);
  }
  return sums;
}

interface Tally {
  project: string;
  tokens: number;
  sessions: number;
  cost: number | null;
}

function tally(days: DailyUsage[], fallback: UsageBreakdown[]): Tally[] {
  const tallies = new Map<string, Tally>();
  for (const row of foldDays(days).projects ?? []) {
    const entry = tallies.get(row.project) ?? {
      project: row.project,
      tokens: 0,
      sessions: 0,
      cost: 0,
    };
    entry.tokens += modelsTotal(row.models).totalTokens;
    entry.sessions += row.sessions;
    entry.cost = (entry.cost ?? 0) + estimateDailyCost(row.models);
    tallies.set(row.project, entry);
  }
  const found =
    tallies.size > 0
      ? [...tallies.values()]
      : fallback.map((row) => ({
          project: row.key,
          tokens: row.tokens.totalTokens,
          sessions: row.sessions,
          cost: null,
        }));
  return found.filter((entry) => entry.tokens > 0);
}

const add = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b);

/** `days` are the scoped range's; projects come from their per-project rows, or
 *  from `fallback` when an older computer sent none (then without cost). A copy
 *  is added to its original's row, and every removed project to one. */
export function projectPanelRows(
  days: DailyUsage[],
  fallback: UsageBreakdown[],
  buckets: ChartBucket[],
  previous?: PreviousUsage,
  copies?: Copies,
): ProjectPanelRow[] {
  const tallies = tally(days, fallback);
  const total = tallies.reduce((sum, entry) => sum + entry.tokens, 0);
  const points = buckets.slice(-SPARK_POINTS).map((bucket) =>
    sumsOf(
      (bucket.projects ?? []).map((row) => ({
        project: row.project,
        tokens: modelsTotal(row.models).totalTokens,
      })),
      copies,
    ),
  );
  const earlier =
    previous &&
    sumsOf(
      previous.projects.map((row) => ({ project: row.key, tokens: row.tokens.totalTokens })),
      copies,
    );
  const rowOf = (key: string, members: Tally[], by: keyof Sums): ProjectPanelRow => {
    const tokens = members.reduce((sum, entry) => sum + entry.tokens, 0);
    const before = earlier?.[by].get(key) ?? 0;
    return {
      key,
      tokens,
      sessions: members.reduce((sum, entry) => sum + entry.sessions, 0),
      cost: members.reduce<number | null>((sum, entry) => add(sum, entry.cost), 0),
      share: tokens / Math.max(1, total),
      change: !earlier ? null : before > 0 ? tokens / before - 1 : "new",
      spark: points.map((point) => point[by].get(key) ?? 0),
      copies: [],
    };
  };
  const groups = new Map<string, Tally[]>();
  for (const entry of tallies) {
    const key = groupOf(entry.project, copies);
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return [...groups].map(([key, members]) => ({
    ...rowOf(key, members, "grouped"),
    copies: members
      .filter((entry) => entry.project !== key)
      .map((entry) => rowOf(entry.project, [entry], "own")),
  }));
}

function changeValue(change: ProjectPanelRow["change"]): number {
  if (change === "new") return Number.POSITIVE_INFINITY;
  return change ?? Number.NEGATIVE_INFINITY;
}

export function sortProjectRows(
  rows: ProjectPanelRow[],
  key: ProjectSortKey,
  descending: boolean,
  nameOf: (key: string) => string,
): ProjectPanelRow[] {
  const measure = (row: ProjectPanelRow): number =>
    key === "cost" ? (row.cost ?? -1) : key === "change" ? changeValue(row.change) : row.tokens;
  return [...rows].sort((a, b) => {
    const primary =
      key === "name" ? nameOf(a.key).localeCompare(nameOf(b.key)) : measure(a) - measure(b);
    if (primary !== 0 && !Number.isNaN(primary)) return descending ? -primary : primary;
    return nameOf(a.key).localeCompare(nameOf(b.key));
  });
}

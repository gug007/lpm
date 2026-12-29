import type { DailyUsage } from "../../types";
import { formatTokenCount } from "../../agentUsageFormat";
import { estimateDailyCost, formatUsd } from "./statsCost";

export const CHART_MODES = ["volume", "cost", "share"] as const;

export type ChartMode = (typeof CHART_MODES)[number];

export interface ProviderFilter {
  claude: boolean;
  codex: boolean;
}

export function niceMax(max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(max)));
  const fraction = max / power;
  const step = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return step * power;
}

export interface ChartTick {
  value: number;
  label: string;
  frac: number;
}

export function niceTicks(niceMaxValue: number, mode: ChartMode): ChartTick[] {
  const fracs = [0, 0.5, 1];
  return fracs.map((frac) => {
    const value = niceMaxValue * frac;
    const label =
      mode === "share"
        ? `${Math.round(frac * 100)}%`
        : frac === 0
          ? "0"
          : formatAmount(value, mode);
    return { value, label, frac };
  });
}

/** One bar's height by agent: dollars when the chart shows cost, else tokens. */
export interface BarAmounts {
  claude: number;
  codex: number;
}

export function barAmounts(day: DailyUsage, mode: ChartMode): BarAmounts {
  if (mode !== "cost") return { claude: day.claudeTokens, codex: day.codexTokens };
  return {
    claude: estimateDailyCost(day.models, "claude"),
    codex: estimateDailyCost(day.models, "codex"),
  };
}

export function formatAmount(value: number, mode: ChartMode): string {
  return mode === "cost" ? formatUsd(value) : formatTokenCount(value);
}

/** The top of the axis for the tallest bar. */
export function axisMax(tallest: number, mode: ChartMode): number {
  return mode === "cost" && tallest > 0 ? niceMax(Math.max(0.02, tallest)) : niceMax(tallest);
}

export function stackSegments(
  { claude, codex }: BarAmounts,
  mode: ChartMode,
  max: number,
): BarAmounts {
  const whole = mode === "share" ? claude + codex : max;
  if (whole <= 0) return { claude: 0, codex: 0 };
  return { claude: claude / whole, codex: codex / whole };
}

export function nearestIndex(
  pointerX: number,
  plotLeft: number,
  plotWidth: number,
  count: number,
): number {
  if (count <= 1 || plotWidth <= 0) return 0;
  const relative = (pointerX - plotLeft) / plotWidth;
  const index = Math.floor(relative * count);
  return Math.min(count - 1, Math.max(0, index));
}

export interface VisibleDaily {
  days: DailyUsage[];
  max: number;
  total: number;
}

export function visibleDaily(daily: DailyUsage[], filter: ProviderFilter): VisibleDaily {
  let max = 0;
  let total = 0;
  const days = daily.map((day) => {
    const claudeTokens = filter.claude ? day.claudeTokens : 0;
    const codexTokens = filter.codex ? day.codexTokens : 0;
    const totalTokens = claudeTokens + codexTokens;
    const shown = (entry: { provider: string }) =>
      entry.provider === "claude"
        ? filter.claude
        : entry.provider === "codex"
          ? filter.codex
          : true;
    const models = (day.models ?? []).filter(shown);
    const projects = day.projects?.filter(shown);
    max = Math.max(max, totalTokens);
    total += totalTokens;
    return { date: day.date, claudeTokens, codexTokens, totalTokens, models, projects };
  });
  return { days, max, total };
}

import { DAY_GRAINS, type Grain } from "./chartBuckets";
import { CHART_MODES, type ChartMode } from "./chartScale";
import { PERIODS } from "./statsPeriods";

export type ChartView = "bars" | "calendar";

/** What the Stats page was last set to. A focused day or project isn't kept. */
export interface StatsChoice {
  days?: number;
  machine?: string;
  view?: ChartView;
  /** Only when it isn't what the period starts with. */
  grain?: Grain;
  mode?: ChartMode;
}

export const DEFAULT_DAYS = 30;

export function normalizeStatsChoice(raw: unknown): StatsChoice | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { days, machine, view, grain, mode } = raw as Record<string, unknown>;
  const choice: StatsChoice = {};
  if (PERIODS.some((period) => period.days === days)) choice.days = days as number;
  if (typeof machine === "string" && machine) choice.machine = machine;
  if (view === "bars" || view === "calendar") choice.view = view;
  if (DAY_GRAINS.includes(grain as Grain)) choice.grain = grain as Grain;
  if (CHART_MODES.includes(mode as ChartMode)) choice.mode = mode as ChartMode;
  return Object.keys(choice).length > 0 ? choice : undefined;
}

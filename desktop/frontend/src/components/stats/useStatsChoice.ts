import { useCallback } from "react";
import { useSettingsStore } from "../../store/settings";
import type { StatsChoice } from "./statsChoice";

const NOTHING_PICKED: StatsChoice = {};

/** What Stats was last set to, and how to change it. */
export function useStatsChoice(): [StatsChoice, (patch: StatsChoice) => void] {
  const choice = useSettingsStore((s) => s.statsChoice) ?? NOTHING_PICKED;
  const pick = useCallback((patch: StatsChoice) => {
    const { statsChoice, update } = useSettingsStore.getState();
    void update({ statsChoice: { ...statsChoice, ...patch } });
  }, []);
  return [choice, pick];
}

import { useEffect, useState } from "react";
import { WorkHistory as ReadWorkHistory } from "../../bridge/commands";
import { PERIODS, type Period, type WorkHistory } from "../workHistory";

// How an lpm from before all time refuses it, on the computer the project is on.
const UNKNOWN_PERIOD = /unknown variant/;

// What the project's computers did in the picked period, read while `open` and
// again when another command has `finished`. Until the period just picked is read,
// it is the last one's. Null from an lpm that doesn't say.
export function useWorkHistory(projectName: string, open: boolean, finished: number) {
  const [period, setPeriod] = useState<Period>("today");
  const [read, setRead] = useState<{ period: Period; history: WorkHistory } | null>(null);
  const [withoutAll, setWithoutAll] = useState<string | null>(null);

  useEffect(() => {
    // It may have been updated by the time the menu opens again.
    if (!open) return setWithoutAll(null);
    let current = true;
    ReadWorkHistory(projectName, period)
      .then((history) => current && setRead({ period, history }))
      .catch((err) => {
        if (!current || period !== "all" || !UNKNOWN_PERIOD.test(String(err))) return;
        setWithoutAll(projectName);
        setPeriod("month");
      });
    return () => {
      current = false;
    };
  }, [projectName, open, period, finished]);

  const periods = withoutAll === projectName ? PERIODS.filter((p) => p.value !== "all") : PERIODS;
  return { periods, period, setPeriod, read };
}

export type WorkHistoryControls = ReturnType<typeof useWorkHistory>;

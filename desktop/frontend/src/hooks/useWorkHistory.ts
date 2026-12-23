import { useEffect, useState } from "react";
import { WorkHistory as ReadWorkHistory } from "../../bridge/commands";
import type { Period, WorkHistory } from "../workHistory";

// What the project's computers did in the picked period, read while `open` and
// again when another command has `finished`. Until the period just picked is read,
// it is the last one's. Null from an lpm that doesn't say.
export function useWorkHistory(projectName: string, open: boolean, finished: number) {
  const [period, setPeriod] = useState<Period>("today");
  const [read, setRead] = useState<{ period: Period; history: WorkHistory } | null>(null);

  useEffect(() => {
    if (!open) return;
    let current = true;
    ReadWorkHistory(projectName, period)
      .then((history) => current && setRead({ period, history }))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [projectName, open, period, finished]);

  return { period, setPeriod, read };
}

export type WorkHistoryControls = ReturnType<typeof useWorkHistory>;

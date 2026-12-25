import { useEffect, useState } from "react";
import { AgentUsageMachines } from "../../../bridge/commands";
import type { MachinesUsage } from "../../types";
import { periodWithUsage } from "./statsPeriods";

/** Which longer period has usage when the one shown has none: its days, null
 *  when the whole history is empty, undefined until that is known. */
export function useEarlierUsage(
  days: number,
  machine: string,
  before: number | undefined,
): number | null | undefined {
  const [earlier, setEarlier] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    let stale = false;
    setEarlier(undefined);
    if (days === 0) return;
    const read = async (longer: number) =>
      ((await AgentUsageMachines(longer, machine, false)) as MachinesUsage).stats;
    periodWithUsage(days, before, read)
      .then((found) => !stale && setEarlier(found))
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [days, machine, before]);

  return earlier;
}

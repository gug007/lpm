import { useCallback, useEffect, useState } from "react";
import { forgetCouldGo, type CouldGo } from "../diskCouldGo";
import { cleaningPlan } from "../diskItems";
import { isCleaning, useDisk } from "../store/disk";

/** A cleanup of `machine` ("" for this computer) away from the Disk space page:
 *  how it goes while `shown`, and what it came to when it started or went on here. */
export function useCleanHere(machine: string, shown: boolean) {
  const run = useDisk((s) => (s.machine === machine ? s.run : null));
  const disk = useDisk((s) => (s.machine === machine ? s.disk : null));
  const isBusyElsewhere = useDisk((s) => isCleaning(s) && s.machine !== machine);
  const isGoing = !!run && !run.over;
  const [sawIt, setSawIt] = useState(false);
  if (isGoing && shown && !sawIt) setSawIt(true);
  if (!run && sawIt) setSawIt(false);
  const mine = run && shown && (isGoing || sawIt) ? run : null;

  const isShown = !!mine;
  useEffect(() => (isShown ? useDisk.getState().watch() : undefined), [isShown]);

  const clean = useCallback(
    (could: CouldGo) => {
      forgetCouldGo(machine);
      void useDisk.getState().cleanThese(machine, cleaningPlan(could));
    },
    [machine],
  );

  return { run: mine, disk, isBusyElsewhere, clean };
}

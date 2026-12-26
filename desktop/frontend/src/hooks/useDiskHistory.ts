import { useEffect, useState } from "react";
import { readHistory } from "../diskApi";
import { onDiskChange } from "../diskEvents";
import type { PastCleaning } from "../diskHistory";

/** The cleanups on `machine`, the latest first; none when its lpm keeps no list. */
export function useDiskHistory(machine: string): PastCleaning[] {
  const [past, setPast] = useState<PastCleaning[]>([]);
  useEffect(() => {
    let gone = false;
    const read = () =>
      void readHistory(machine)
        .catch(() => [])
        .then((past) => {
          if (!gone) setPast(past);
        });
    read();
    const off = onDiskChange(machine, read);
    return () => {
      gone = true;
      off();
    };
  }, [machine]);
  return past;
}

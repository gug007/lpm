import { useCallback, useEffect, useState } from "react";
import { readDisk } from "../diskApi";
import { addUpCouldGo, type CouldGo } from "../diskCouldGo";
import type { DiskSpace } from "../diskSpace";
import { isNearlyFull } from "../storageFull";
import { useTerminalStorageFull as useHeard } from "../store/terminalStorageFull";
import { useSweep } from "./useSweep";

const LOOK = { firstDelayMs: 0, everyMs: 30_000, focusThrottleMs: 3_000 };

// Whether the disk of `machine` ("" for this computer) really is full, once the
// output of `id` says so, and how much could go. Looked at only while the
// terminal is on screen, and `held` while the person is freeing up space there.
export function useTerminalStorageFull(id: string, machine: string, visible: boolean, held: boolean) {
  const heard = useHeard((s) => !!s.heard[id]);
  const [disk, setDisk] = useState<DiskSpace | null>(null);
  const [couldGo, setCouldGo] = useState<CouldGo | null>(null);
  const hide = useCallback(() => {
    setDisk(null);
    setCouldGo(null);
  }, []);
  const looks = heard && visible && !held;

  useSweep(
    async () => {
      const now = await readDisk(machine);
      if (!now || !useHeard.getState().heard[id]) return;
      if (isNearlyFull(now)) return setDisk(now);
      hide();
      useHeard.getState().settle(id);
    },
    looks,
    LOOK,
  );

  const adds = looks && !!disk;
  useEffect(() => {
    if (!adds) return;
    setCouldGo(null);
    return addUpCouldGo(machine, setCouldGo);
  }, [adds, machine]);

  const dismiss = useCallback(() => {
    hide();
    useHeard.getState().dismiss(id);
  }, [hide, id]);

  return { disk: heard ? disk : null, couldGo, dismiss };
}

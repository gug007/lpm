import { visitFromSettings } from "./settingsVisit";
import { useAppStore } from "./store/app";
import { useDisk } from "./store/disk";

/** Opens Disk space on `machine` at its automatic cleanup, with the way back to
 *  Settings when that's where it was asked for. */
export function openDiskSettings(machine: string, isFromSettings: boolean): void {
  useDisk.getState().showAutomatic(machine);
  if (isFromSettings) visitFromSettings("disk");
  useAppStore.getState().setView("disk");
}

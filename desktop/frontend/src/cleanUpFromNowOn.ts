import { DiskAutoNow, PeerInvoke, PeerSettingsGet, PeerSettingsSet } from "../bridge/commands";
import { DEFAULT_AUTO_CLEANUP } from "./autoCleanup";
import { settingsFromFile, useSettingsStore } from "./store/settings";

/** Turns on Clean up automatically on `machine` ("" for this computer) as it's set
 *  up there, and has the first cleanup come now. False when it only comes later. */
export async function cleanUpFromNowOn(machine: string): Promise<boolean> {
  if (!machine) {
    const { autoCleanup, update } = useSettingsStore.getState();
    await update({ autoCleanup: { ...DEFAULT_AUTO_CLEANUP, ...autoCleanup, on: true } });
    return DiskAutoNow();
  }
  const { autoCleanup } = settingsFromFile(await PeerSettingsGet(machine));
  await PeerSettingsSet(machine, { autoCleanup: { ...DEFAULT_AUTO_CLEANUP, ...autoCleanup, on: true } });
  return (await PeerInvoke(machine, "disk_auto_now", {})) === true;
}

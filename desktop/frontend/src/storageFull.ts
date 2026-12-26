import { LOW_SHARE, type DiskSpace } from "./diskSpace";

// How a full disk refuses a write: Unix, Windows, a quota, SQLite. It is the
// computer's state and no fault of the app's, so the person is told
// (storageFullNotice.ts) and it stays out of crash reports.
const STORAGE_FULL =
  /No space left on device|not enough space on the disk|Disk quota exceeded|database or disk is full/i;
const LONGEST = "not enough space on the disk".length;

export function isStorageFull(reason: unknown): boolean {
  const text = reason instanceof Error ? reason.message : typeof reason === "string" ? reason : "";
  return STORAGE_FULL.test(text);
}

/** Hears output that comes in pieces: whether one says the disk is full, by
 *  itself or together with the end of the piece before it. */
export function storageFullListener(): (output: string) => boolean {
  let end = "";
  return (output) => {
    const seam = end + output.slice(0, LONGEST);
    end = output.length < LONGEST ? (end + output).slice(-LONGEST) : output.slice(-LONGEST);
    return STORAGE_FULL.test(seam) || STORAGE_FULL.test(output);
  };
}

const GB = 1e9;
// What a build can still fail on, as automatic cleanup sees it (auto/plan.rs).
const ENOUGH = 20 * GB;

/** Whether `disk` has so little left that a command can run out of room on it. */
export function isNearlyFull({ free, total }: DiskSpace): boolean {
  return total > 0 && free < Math.min(ENOUGH, total * LOW_SHARE);
}

/** Whether as good as nothing is left. */
export const isFull = ({ free }: DiskSpace) => free < GB;

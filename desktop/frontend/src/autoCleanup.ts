import type { Gone } from "./diskHistory";
import type { DiskSpace } from "./diskSpace";
import { formatDisk, GB } from "./formatDisk";

// Disk space › Clean up automatically. disk/auto/plan.rs reads it the same way
// and offers the same choices.

export type CleanupEvery = "day" | "week" | "month";

export interface AutoCleanup {
  on: boolean;
  every: CleanupEvery;
  unusedDays: number;
  // Clean up early with less free than this; 0 is never.
  belowGb: number;
  // Take ticked simulators and the like, too, which can't be restored. Left out
  // while it's off: an older lpm on a connected computer doesn't know it.
  forGood?: boolean;
}

export const DEFAULT_AUTO_CLEANUP: AutoCleanup = { on: false, every: "week", unusedDays: 3, belowGb: 100 };

export const CLEANUP_EVERY: readonly { value: CleanupEvery; label: string }[] = [
  { value: "day", label: "Every day" },
  { value: "week", label: "Every week" },
  { value: "month", label: "Every month" },
];
export const UNUSED_DAYS = [1, 3, 7, 30];
export const BELOW_GB = [0, 50, 100, 200];

export function normalizeAutoCleanup(raw: unknown): AutoCleanup {
  const { on, every, unusedDays, belowGb, forGood } = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    on: on === true,
    every: CLEANUP_EVERY.find((e) => e.value === every)?.value ?? DEFAULT_AUTO_CLEANUP.every,
    unusedDays: UNUSED_DAYS.find((n) => n === unusedDays) ?? DEFAULT_AUTO_CLEANUP.unusedDays,
    belowGb: BELOW_GB.find((n) => n === belowGb) ?? DEFAULT_AUTO_CLEANUP.belowGb,
    ...(forGood === true && { forGood }),
  };
}

// A cleanup lpm did by itself; the times are Unix seconds.
export interface PastCleanup {
  started: number;
  // None while it's still going, or waits for nobody to be around again.
  finished: number | null;
  cleaned: Gone[];
  // The disk was nearly full, so it didn't wait until nobody was around.
  urgent?: boolean;
}

export interface AutoCleanupStatus {
  next: number | null;
  last: PastCleanup | null;
  // The latest one before `last` that freed something.
  earlier?: PastCleanup | null;
}

export const AUTO_CLEANUP_CHANGED = "disk-auto-changed";
export const AUTO_CLEANUP_DONE = "disk-auto-done";
export const PEER_AUTO_CLEANUP_DONE = "peer-disk-auto-done";
// The disk is getting full while cleaning up by itself is off, or can't keep up.
export const DISK_LOW = "disk-low";
export const PEER_DISK_LOW = "peer-disk-low";
// How much is free while this computer's disk is low; null once it has room again.
export const DISK_ROOM_CHANGED = "disk-room-changed";

const DAY_MS = 86_400_000;
const midnight = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);

/** "today", "tomorrow", "yesterday", "Monday" within a week, else "January 1". */
export function dayName(at: number, nowMs: number): string {
  const days = Math.round((midnight(at * 1000) - midnight(nowMs)) / DAY_MS);
  if (days === 0) return "today";
  if (Math.abs(days) === 1) return days > 0 ? "tomorrow" : "yesterday";
  const near = Math.abs(days) < 7;
  return new Date(at * 1000).toLocaleDateString("en-US", near ? { weekday: "long" } : { month: "long", day: "numeric" });
}

/** What a limit above the space that is free now means: it cleans up daily. */
export const lowSpaceText = ({ every, belowGb }: AutoCleanup, disk: DiskSpace | null): string | undefined =>
  disk && every !== "day" && disk.free < belowGb * GB
    ? `${formatDisk(disk.free)} is free now, so it cleans up every day until there is more room.`
    : undefined;

/** When the next one comes; `where` is "your Mac" or "that computer". */
export function nextCleanupText(status: AutoCleanupStatus, nowMs: number, where: string): string {
  const { next, last } = status;
  if (next === null) return "";
  const due = next * 1000 <= nowMs || (last !== null && last.finished === null);
  return due
    ? `Next cleanup: as soon as ${where} is idle and plugged in.`
    : `Next cleanup: ${dayName(next, nowMs)}, once ${where} is idle and plugged in.`;
}

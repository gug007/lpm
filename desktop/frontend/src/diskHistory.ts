import { dayName } from "./autoCleanup";
import type { DiskGroupId } from "./diskGroups";
import { itemTitle, type DiskCleaned, type DiskItem } from "./diskItems";
import { capitalized } from "./speech";

export interface Gone {
  group: DiskGroupId;
  name: string;
  freed: number;
}

// src-tauri/src/disk/history.rs keeps them, the latest first.
export interface PastCleaning {
  // When it started, in Unix seconds.
  at: number;
  by: "you" | "lpm" | "command" | "phone";
  cleaned: Gone[];
}

/** What a cleanup took so far, to remember. */
export function takenSoFar(plan: readonly DiskItem[], results: Readonly<Record<string, DiskCleaned>>): Gone[] {
  return plan.flatMap((item) => {
    const freed = results[item.id]?.freed ?? 0;
    return freed > 0 ? [{ group: item.group, name: itemTitle(item), freed }] : [];
  });
}

const BY: Record<PastCleaning["by"], string> = {
  you: "You",
  lpm: "lpm, by itself",
  command: "lpm disk clean",
  phone: "You, from your phone",
};

export const cleanedBy = (past: PastCleaning) => BY[past.by] ?? BY.you;

/** "Yesterday, 14:05". */
export function cleanedWhen(past: PastCleaning, nowMs: number): string {
  const time = new Date(past.at * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `${capitalized(dayName(past.at, nowMs))}, ${time}`;
}

export const freedIn = ({ cleaned }: { cleaned: readonly Gone[] }) => cleaned.reduce((n, gone) => n + gone.freed, 0);

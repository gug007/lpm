import type { DiskCleaned, DiskItem } from "./diskItems";
import type { DiskSpace } from "./diskSpace";
import { formatDisk } from "./formatDisk";
import { plural } from "./projectArchive";

// How a cleanup someone started goes, and what to say once it's over.

export interface CleanRun {
  plan: DiskItem[];
  results: Record<string, DiskCleaned>;
  stopping: boolean;
  over: boolean;
  freeBefore: number | null;
}

export const freedBy = (run: CleanRun) => Object.values(run.results).reduce((n, r) => n + r.freed, 0);

/** "One thing couldn't be fully cleaned." */
export function problemsText(run: CleanRun): string {
  const problems = Object.values(run.results).filter((r) => r.problem).length;
  return problems > 0 ? `${problems === 1 ? "One thing" : `${problems} things`} couldn't be fully cleaned.` : "";
}

/** What the page says about a cleanup that is over. */
export function afterRun(run: CleanRun, disk: DiskSpace | null): { title: string; text: string } {
  const freed = freedBy(run);
  const gained = disk && run.freeBefore !== null ? disk.free - run.freeBefore : freed;
  const kept = Object.values(run.results).reduce((n, r) => n + (r.kept ?? 0), 0);
  const text = [
    disk && `${formatDisk(disk.free)} is free now.`,
    freed > 1e9 && gained < freed / 2 && "It can take a while until all of it shows as free.",
    kept > 0 && `Kept ${plural(kept, "finished app build")}.`,
    run.plan.some((item) => !run.results[item.id]) && "You stopped early. Everything else is untouched.",
    problemsText(run),
  ];
  return { title: freed > 0 ? `Freed ${formatDisk(freed)}` : "Nothing was deleted", text: text.filter(Boolean).join(" ") };
}

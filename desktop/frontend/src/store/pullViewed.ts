import { create } from "zustand";
import { writeLocalJson } from "../localJson";
import type { PullChanges } from "../pulls";
import { newest, readKept, type Kept } from "./keptEntries";

// The files ticked off in each pull request, by its address: every copy of the
// project shares them, and they outlive a restart.

type PullFile = PullChanges["files"][number];
/** What each file held when it was ticked, by path. */
type Ticks = Record<string, string>;
interface Entry extends Kept {
  ticks: Ticks;
}

interface PullViewedStore {
  pulls: Record<string, Entry>;
  toggle: (url: string, file: PullFile, head: string) => void;
}

const KEY = "lpm-pull-viewed";
const KEPT = 60;
const NONE: Ticks = {};

// An older lpm on a paired computer doesn't say what a file holds: there, a new
// commit takes every tick away.
const contentsOf = (file: PullFile, head: string) => file.contents ?? head;

export const usePullViewed = create<PullViewedStore>((set, get) => ({
  pulls: readKept<Entry>(KEY, "ticks"),
  toggle: (url, file, head) => {
    const { [url]: entry, ...rest } = get().pulls;
    const { [file.path]: seen, ...ticks } = entry?.ticks ?? NONE;
    const contents = contentsOf(file, head);
    if (seen !== contents) ticks[file.path] = contents;
    const pulls = newest(rest, KEPT - 1);
    if (Object.keys(ticks).length > 0) pulls[url] = { at: Date.now(), ticks };
    writeLocalJson(KEY, pulls);
    set({ pulls });
  },
}));

export const usePullTicks = (url: string): Ticks => usePullViewed((s) => s.pulls[url]?.ticks ?? NONE);

/** The files ticked as they are now, and the ones that changed after. */
export function viewedFiles({ files, head }: PullChanges, ticks: Ticks) {
  const viewed = new Set<string>();
  const changed = new Set<string>();
  for (const file of files) {
    const seen = ticks[file.path];
    if (seen !== undefined) (seen === contentsOf(file, head) ? viewed : changed).add(file.path);
  }
  return { viewed, changed };
}

import type { DiskGroupId } from "../diskGroups";
import type { Earlier } from "../diskGrowth";
import type { DiskItem, DiskPlace, LeftAlone } from "../diskItems";
import type { DiskOutlook } from "../diskOutlook";
import { NO_PICKS, type DiskPicks } from "../diskPicks";
import type { CleanRun } from "../diskRun";
import type { DiskSpace } from "../diskSpace";

// Whether that computer remembers the ticks: an older lpm there doesn't, and one
// that can't read them any more won't clean by itself until they are reset.
export type PickMemory = "kept" | "older" | "unread";

export interface DiskState {
  // "" for this computer, else a paired one's slug.
  machine: string;
  disk: DiskSpace | null;
  outlook: DiskOutlook | null;
  items: DiskItem[];
  left: LeftAlone[];
  // What could go in the places in use, by place, once nothing uses them.
  held: Record<string, number>;
  // What someone ticked or unticked, now or earlier; the rest is as lpm picks it.
  picks: DiskPicks;
  memory: PickMemory;
  toCheck: number;
  // The places not looked in yet; empty until they are known, too.
  waiting: DiskPlace[];
  // The places someone has looked in once more, by themselves.
  again: readonly string[];
  // What each item took before today, once a check is done.
  earlier: Earlier;
  checkedAt: number | null;
  // The groups by their size when the last check ended, so that ticking moves no row.
  order: readonly DiskGroupId[];
  // From when the sizes are that a new check hasn't got to; null on the first one.
  sizesFrom: number | null;
  error: string | null;
  // Whether what the last automatic cleanup deleted is unfolded, until the page closes.
  lastOpen: boolean;
  // Someone came for the automatic cleanup's settings, so its card comes first.
  automaticFirst: boolean;
  // What the question before a cleanup is about: what is ticked, or one row.
  asking: "ticked" | DiskItem | null;
  // Outlives the page, so leaving it doesn't stop a cleanup.
  run: CleanRun | null;
  // How many of the page are open, and how many other places say how the cleanup goes.
  pages: number;
  watched: number;

  open: () => void;
  leave: () => void;
  // Checks what isn't, unless a cleanup is on screen.
  goOn: () => void;
  look: () => void;
  weigh: () => void;
  scan: (machine?: string) => Promise<void>;
  // Turns to another computer, if it isn't that one already.
  show: (machine: string) => void;
  showLast: (machine: string) => void;
  showAutomatic: (machine: string) => void;
  // Look in one place again, as something changed there.
  lookAgain: (place: DiskPlace) => Promise<void>;

  // Ticks `items` of one group, or all of it.
  pick: (group: DiskGroupId, on: boolean, items?: readonly DiskItem[]) => void;
  // How much of one goes: what nothing used for so many days, or 0 for all of it.
  pickAge: (item: DiskItem, days: number) => void;
  reset: () => void;
  // Never clean a place again, or allow it again.
  keep: (place: DiskPlace) => Promise<void>;
  allow: (place: DiskPlace) => Promise<void>;
  // List a folder on that computer, or don't any more.
  addFolder: (path: string) => Promise<void>;
  forgetFolder: (place: string) => Promise<void>;

  ask: (about: DiskState["asking"]) => void;
  // `emptied` keeps the ticked simulators and only empties them.
  // What is in `once` is unticked again.
  clean: (emptied?: boolean, once?: readonly DiskGroupId[]) => Promise<void>;
  // Cleans these on `machine`, ticked or not, which stays as it is.
  cleanThese: (machine: string, plan: DiskItem[], emptied?: boolean) => Promise<void>;
  stop: () => void;
  finish: () => void;
  // Returns how to say that nobody watches from there any more.
  watch: () => () => void;
}

export type SetDisk = (next: Partial<DiskState> | ((s: DiskState) => Partial<DiskState>)) => void;
export type GetDisk = () => DiskState;

/** What is known of a computer nobody looked at yet. */
export const UNSEEN = {
  disk: null,
  outlook: null,
  items: [],
  left: [],
  held: {},
  picks: NO_PICKS,
  memory: "kept",
  toCheck: 0,
  waiting: [],
  earlier: {},
  checkedAt: null,
  order: [],
  sizesFrom: null,
  error: null,
} satisfies Partial<DiskState>;

/** Whether a row can be cleaned by itself: once all is checked, and nothing uses it. */
export const canGoAlone = (s: Pick<DiskState, "run" | "checkedAt">, item: DiskItem) =>
  !item.busy && !s.run && s.checkedAt !== null;

export const isCleaning = (s: Pick<DiskState, "run">) => !!s.run && !s.run.over;

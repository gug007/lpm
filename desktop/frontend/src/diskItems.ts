import { checkState, type CheckState } from "./components/checkState";
import { listNames } from "./components/ignored/syncWords";
import { GROUPS, isSafeGroup, type DiskGroup, type DiskGroupId } from "./diskGroups";
import { isWindows } from "./platform";
import { plural } from "./projectArchive";

// A folder that goes with an item, by its path in the project.
export interface DiskPart {
  path: string;
  bytes: number;
}

// What a paired computer with an older lpm doesn't say is optional.
export interface DiskItem {
  id: string;
  group: DiskGroupId;
  name: string;
  // The project it's in, by its name on its own computer.
  project: string | null;
  bytes: number;
  usedAt: number | null;
  // Whether it's picked until someone says otherwise.
  tick: boolean;
  // A finished copy's pull request.
  mergedIn?: number;
  // What exactly goes, biggest first, where one row stands for several folders.
  parts?: DiskPart[];
  // The item that takes this one with it.
  within?: string | null;
  // What to say instead of when it was last used.
  note?: string | null;
  // Why it's only shown and can't go now.
  busy?: string | null;
}

export interface DiskPlace {
  id: string;
  name: string;
  // Someone said never to clean it.
  kept?: boolean;
}

// Why nothing in a place can go for now.
export interface LeftAloneReason {
  why: string;
  inUse: boolean;
  kept?: boolean;
}

export interface DiskLook {
  items: DiskItem[];
  leftAlone: LeftAloneReason | null;
}

export interface DiskCleaned {
  freed: number;
  problem: string | null;
  // The finished app builds that stayed.
  kept?: number;
}

export type LeftAlone = DiskPlace & LeftAloneReason;

export type Picked = Readonly<Record<string, boolean>>;

export interface DiskItemRow extends DiskItem {
  checked: boolean;
}

export interface DiskGroupRow extends DiskGroup {
  items: DiskItemRow[];
  bytes: number;
  chosen: number;
  state: CheckState;
}

export const bytesOf = (items: readonly DiskItem[]) => items.reduce((n, item) => n + item.bytes, 0);

/** Whether an item goes with one of `going`: what a copy or a simulator holds. */
function goesWith(going: readonly DiskItem[]): (item: DiskItem) => boolean {
  const ids = new Set(going.map((i) => i.id));
  const copies = new Set(going.filter((i) => i.group === "copies").map((i) => i.project));
  return (item) =>
    (!!item.within && ids.has(item.within)) || (item.group !== "copies" && !!item.project && copies.has(item.project));
}

/** The groups that have something in them, biggest item first. What goes with a
 *  picked copy or simulator isn't listed on its own as well. */
export function groupRows(items: readonly DiskItem[], picked: Picked): DiskGroupRow[] {
  const isPicked = (item: DiskItem) => !item.busy && (picked[item.id] ?? item.tick);
  const isCovered = goesWith(items.filter(isPicked));
  return GROUPS.flatMap((group) => {
    const own = items
      .filter((i) => i.group === group.id && !isCovered(i))
      .map((i) => ({ ...i, checked: isPicked(i) }))
      .sort((a, b) => b.bytes - a.bytes);
    if (own.length === 0) return [];
    const chosen = own.filter((i) => i.checked);
    const text = group.id === "caches" ? `Kept by ${listNames(own.map((i) => i.name))} to install faster` : group.text;
    return [
      { ...group, text, items: own, bytes: bytesOf(own), chosen: bytesOf(chosen), state: checkState(chosen.length, own.filter((i) => !i.busy).length) },
    ];
  });
}

/** What Clean up deletes, in the order the page lists it. */
export function cleaningPlan(groups: readonly DiskGroupRow[]): DiskItem[] {
  return groups.flatMap((g) => g.items.filter((i) => i.checked));
}

export interface CleaningStep {
  id: DiskGroupId;
  name: string;
  status: string;
  tone: "freed" | "now" | "quiet";
}

/** How far each group of `plan` is, given what happened to its items so far. */
export function cleaningSteps(
  plan: readonly DiskItem[],
  results: Readonly<Record<string, DiskCleaned>>,
  over: boolean,
): CleaningStep[] {
  const next = plan.find((item) => !results[item.id]);
  return GROUPS.flatMap(({ id, name }): CleaningStep[] => {
    const own = plan.filter((item) => item.group === id);
    if (own.length === 0) return [];
    if (!over && next?.group === id) return [{ id, name, status: "Cleaning…", tone: "now" }];
    if (!over && own.some((item) => !results[item.id])) return [{ id, name, status: "Waiting", tone: "quiet" }];
    const freed = own.reduce((n, item) => n + (results[item.id]?.freed ?? 0), 0);
    return [
      freed > 0
        ? { id, name, status: `Freed ${formatDisk(freed)}`, tone: "freed" }
        : { id, name, status: "Not cleaned", tone: "quiet" },
    ];
  });
}

/** What is left to list once `results` are in: the items that are gone, and
 *  those of a copy that is, drop out. */
export function afterCleaning(
  items: readonly DiskItem[],
  results: Readonly<Record<string, DiskCleaned>>,
): DiskItem[] {
  const gone = (item: DiskItem) => !!results[item.id] && !results[item.id].problem;
  const isCovered = goesWith(items.filter(gone));
  return items
    .filter((i) => !gone(i) && !isCovered(i))
    .map((i) => ({ ...i, bytes: Math.max(0, i.bytes - (results[i.id]?.freed ?? 0)) }));
}

// macOS and Linux count a disk in thousands, as its maker does; Windows in 1024s.
const UNIT = isWindows ? 1024 : 1000;

/** "14.1 GB", as the system's own storage settings would say it. */
export function formatDisk(bytes: number): string {
  let value = Math.max(0, bytes) / UNIT ** 2;
  let unit = "MB";
  for (const bigger of ["GB", "TB"]) {
    if (value < UNIT * 0.9995) break;
    value /= UNIT;
    unit = bigger;
  }
  const digits = unit === "MB" || value >= 99.95 ? 0 : 1;
  return `${value.toFixed(digits).replace(/\.0$/, "")} ${unit}`;
}

const DAY_S = 86_400;

function ago(at: number, nowMs: number): string {
  const days = Math.floor((nowMs / 1000 - at) / DAY_S);
  if (days < 1) return "in the last day";
  if (days < 14) return `${plural(days, "day")} ago`;
  if (days < 61) return `${plural(Math.floor(days / 7), "week")} ago`;
  return `${plural(Math.floor(days / 30), "month")} ago`;
}

/** What an item's row says beside its name. */
export function itemNote(item: DiskItem, nowMs: number): string {
  if (item.busy || item.note) return item.busy || item.note!;
  if (item.mergedIn) return `Merged in #${item.mergedIn}`;
  if (item.group === "caches") return "All projects";
  if (item.usedAt === null) return "";
  const used = ago(item.usedAt, nowMs);
  return item.group === "build" && !item.project ? `All projects, used ${used}` : `Used ${used}`;
}

export const UNCHECKED: LeftAloneReason = { why: "Couldn't be checked", inUse: false };
export const KEPT: LeftAloneReason = { why: "You asked lpm never to clean this", inUse: false, kept: true };

const PROJECT = "project/";
export const isProjectPlace = (id: string) => id.startsWith(PROJECT);

/** The place to name when someone says never to clean `item`: all of a project,
 *  or a download cache. None for what can't be kept. */
export function keepPlace(item: DiskItem): string | null {
  if (item.project) return PROJECT + item.project;
  return item.id.startsWith("cache/") ? item.id : null;
}

/** What automatic cleanup would take now (disk/auto.rs), biggest first. */
export function wouldClean(items: readonly DiskItem[], unusedDays: number, nowMs: number): DiskItem[] {
  const before = nowMs / 1000 - unusedDays * DAY_S;
  return items
    .filter((i) => i.tick && !i.busy && isSafeGroup(i.group) && i.usedAt !== null && i.usedAt < before)
    .sort((a, b) => b.bytes - a.bytes);
}

/** `held` is what the ones in use hold, by place, as far as it's known. */
export function leftAloneTitle(left: readonly LeftAlone[], held: Readonly<Record<string, number>> = {}): string {
  const bytes = left.reduce((n, l) => n + (held[l.id] ?? 0), 0);
  const more = bytes >= WORTH_SAYING ? `. ${formatDisk(bytes)} can go once nothing is using them` : "";
  return whyLeftAlone(left) + more;
}

const WORTH_SAYING = 1e6;

function whyLeftAlone(left: readonly LeftAlone[]): string {
  const one = left.length === 1;
  const noun = left.every((l) => isProjectPlace(l.id)) ? "project" : "thing";
  const what = plural(left.length, noun);
  if (left.some((l) => !l.inUse)) return `lpm leaves ${what} alone`;
  return one ? `${what} is in use, so lpm leaves it alone` : `${what} are in use, so lpm leaves them alone`;
}

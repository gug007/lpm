import { checkState, type CheckState } from "./components/checkState";
import { listNames } from "./components/ignored/syncWords";
import { DISK_GROUP_NAMES, GROUPS, isProjectCopy, type DiskGroup, type DiskGroupId } from "./diskGroups";
import { goingPart } from "./diskAge";
import { isTicked, type DiskPicks } from "./diskPicks";
import { formatDisk } from "./formatDisk";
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
  // Which one it is where `name` alone doesn't say: "core/target".
  folder?: string | null;
  // The project it's in, by its name on its own computer.
  project: string | null;
  bytes: number;
  usedAt: number | null;
  // When lpm last emptied a download cache; null for never.
  emptiedAt?: number | null;
  // How much of it nothing used for so many days, for each choice of
  // UNUSED_DAYS; empty when that can't be told.
  aged?: { days: number; bytes: number }[];
  // Only what nothing used for so many days goes, and `bytes` is that much.
  days?: number;
  // Whether lpm picks it, until someone says otherwise (diskPicks.ts).
  tick: boolean;
  // A finished copy's pull request.
  mergedIn?: number;
  // What exactly goes, biggest first, where one row stands for several folders.
  parts?: DiskPart[];
  // The item that takes this one with it.
  within?: string | null;
  // What to say instead of when it was last used.
  note?: string | null;
  // It may hold work that is nowhere else, so it goes only by hand.
  onlyHere?: boolean;
  // Why it's only shown and can't go now.
  busy?: string | null;
  // The folder its parts are in, when it isn't a project's.
  root?: string | null;
  // The place it was found in; the store writes it down.
  place?: string;
}

export interface DiskPlace {
  id: string;
  name: string;
  // Someone said never to clean it.
  kept?: boolean;
  // Nothing in it comes back by itself.
  forGood?: boolean;
}

// Why what isn't listed of a place can't go for now.
export interface LeftAloneReason {
  why: string;
  inUse: boolean;
  kept?: boolean;
  // It couldn't be looked in, and another look may work.
  unchecked?: boolean;
  // The projects whose services are all that uses it.
  services?: string[];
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
  // Only the old part went.
  isPart?: boolean;
}

export type LeftAlone = DiskPlace & LeftAloneReason;

export interface DiskItemRow extends DiskItem {
  checked: boolean;
  // What goes of it: all of it, or only the old part.
  going: DiskItem;
}

export interface DiskGroupRow extends DiskGroup {
  items: DiskItemRow[];
  bytes: number;
  chosen: number;
  state: CheckState;
}

/** What an item is called where its row isn't there to look at. */
export const itemTitle = ({ name, folder }: Pick<DiskItem, "name" | "folder">) => (folder ? `${name} · ${folder}` : name);

/** What `items` take: one that goes with another of them counts once. */
export function bytesOf(items: readonly DiskItem[]): number {
  const isPart = goesWith(items);
  return items.reduce((n, item) => n + (isPart(item) ? 0 : item.bytes), 0);
}

/** Whether an item goes with one of `going`: what a copy or a simulator holds. */
export function goesWith(going: readonly DiskItem[]): (item: DiskItem) => boolean {
  const ids = new Set(going.map((i) => i.id));
  const copies = new Set(going.filter((i) => isProjectCopy(i.group)).map((i) => i.project));
  return (item) =>
    (!!item.within && ids.has(item.within)) || (!isProjectCopy(item.group) && !!item.project && copies.has(item.project));
}

const MOST_TOOLS = 5;

/** "npm, Go and Cargo", with the smallest ones only counted. */
function toolsOf(caches: readonly DiskItem[]): string {
  const names = [...new Set(caches.map((i) => i.name))];
  if (names.length <= MOST_TOOLS) return listNames(names);
  const shown = names.slice(0, MOST_TOOLS - 1);
  return listNames([...shown, `${names.length - shown.length} more`]);
}

// Which list a group is in, and there, whether it can't be restored.
const partOf = ({ safe, gone }: DiskGroup) => (safe ? 0 : gone ? 2 : 1);

/** The groups as `order` has them, in their part of the page. One that isn't in
 *  it comes last there. */
function inOrder(order: readonly DiskGroupId[]): readonly DiskGroup[] {
  if (order.length === 0) return GROUPS;
  const at = (id: DiskGroupId) => (order.includes(id) ? order.indexOf(id) : order.length);
  return [...GROUPS].sort((a, b) => partOf(a) - partOf(b) || at(a.id) - at(b.id));
}

/** The groups by what they take now, biggest first. */
export const sizeOrder = (groups: readonly DiskGroupRow[]): DiskGroupId[] =>
  [...groups].sort((a, b) => b.bytes - a.bytes).map((g) => g.id);

/** The groups that have something in them, biggest item first. What goes with a
 *  picked copy or simulator isn't listed on its own as well. */
export function groupRows(items: readonly DiskItem[], picks: DiskPicks, order: readonly DiskGroupId[] = []): DiskGroupRow[] {
  const isPicked = (item: DiskItem) => !item.busy && isTicked(item, picks);
  const isCovered = goesWith(items.filter(isPicked));
  return inOrder(order).flatMap((group) => {
    const own = items
      .filter((i) => i.group === group.id && !isCovered(i))
      .map((i) => ({ ...i, checked: isPicked(i), going: goingPart(i, picks) }))
      .sort((a, b) => b.bytes - a.bytes);
    if (own.length === 0) return [];
    const chosen = own.filter((i) => i.checked);
    const state = checkState(chosen.length, own.filter((i) => !i.busy).length);
    const text = group.id === "caches" ? `Kept by ${toolsOf(own)} to install faster` : group.text;
    return [
      {
        ...group,
        text,
        items: own,
        bytes: bytesOf(own),
        chosen: bytesOf(chosen.map((i) => i.going)),
        state: state === "all" && chosen.some((i) => i.going.days) ? "some" : state,
      },
    ];
  });
}

/** What else could go: listed, not ticked and not in use. What is part of a ticked
 *  one, or has a ticked part, counts once. */
export function undecidedBytes(groups: readonly DiskGroupRow[]): number {
  const free = groups.flatMap((g) => g.items.filter((i) => !i.busy));
  return Math.max(0, bytesOf(free) - bytesOf(free.filter((i) => i.checked).map((i) => i.going)));
}

/** One row by itself, as if nothing else were ticked. */
export function onlyRow(item: DiskItem, picks: DiskPicks): DiskGroupRow[] {
  const going = goingPart(item, picks);
  const { bytes } = going;
  return GROUPS.filter((g) => g.id === item.group).map((group) => ({
    ...group,
    items: [{ ...item, checked: true, going }],
    bytes,
    chosen: bytes,
    state: "all",
  }));
}

/** How much of a partly ticked group lpm left out for being used in the last day,
 *  while the choice is still lpm's own. */
export function recentBytes({ id, items, state }: DiskGroupRow, picks: DiskPicks, nowMs: number): number {
  const hasOwn = picks.groups[id] !== undefined || Object.values(picks.items).some((pick) => pick.group === id);
  if (state !== "some" || hasOwn) return 0;
  const isRecent = (i: DiskItem) => i.usedAt !== null && i.usedAt > nowMs / 1000 - DAY_S;
  // One with a note is left out for what that says.
  return bytesOf(items.filter((i) => !i.checked && !i.busy && !i.tick && !i.note && isRecent(i)));
}

/** What Clean up deletes, in the order the page lists it. */
export function cleaningPlan(groups: readonly DiskGroupRow[]): DiskItem[] {
  return groups.flatMap((g) => g.items.filter((i) => i.checked).map((i) => i.going)).filter((i) => !i.days || i.bytes > 0);
}

export interface CleaningStep {
  id: DiskGroupId;
  name: string;
  status: string;
  tone: "freed" | "now" | "quiet";
}

/** How far each group of `plan` is, in its order, given what happened to its items so far. */
export function cleaningSteps(
  plan: readonly DiskItem[],
  results: Readonly<Record<string, DiskCleaned>>,
  over: boolean,
): CleaningStep[] {
  const next = plan.find((item) => !results[item.id]);
  return [...new Set(plan.map((item) => item.group))].flatMap((id): CleaningStep[] => {
    const name = DISK_GROUP_NAMES[id];
    const own = plan.filter((item) => item.group === id);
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
  const gone = ({ id, bytes }: DiskItem) => {
    const done = results[id];
    return !!done && !done.problem && (!done.isPart || done.freed >= bytes);
  };
  const isCovered = goesWith(items.filter(gone));
  const freed = (item: DiskItem) =>
    [item, ...items.filter((i) => i.within === item.id)].reduce((n, i) => n + (results[i.id]?.freed ?? 0), 0);
  return items
    .filter((i) => !gone(i) && !isCovered(i))
    .map((i) => {
      const less = (bytes: number) => Math.max(0, bytes - freed(i));
      return { ...i, bytes: less(i.bytes), ...(i.aged && { aged: i.aged.map((a) => ({ ...a, bytes: less(a.bytes) })) }) };
    });
}

export const DAY_S = 86_400;

function ago(at: number, nowMs: number): string {
  const days = Math.floor((nowMs / 1000 - at) / DAY_S);
  if (days < 1) return "in the last day";
  if (days < 14) return `${plural(days, "day")} ago`;
  if (days < 61) return `${plural(Math.floor(days / 7), "week")} ago`;
  return `${plural(Math.floor(days / 30), "month")} ago`;
}

/** What an item's row says beside its name. */
export function itemNote(item: DiskItem, nowMs: number): string {
  if (item.group === "worktrees") {
    const changed = item.usedAt !== null && `Changed ${ago(item.usedAt, nowMs)}`;
    return [item.busy || item.note, changed].filter(Boolean).join(" · ");
  }
  if (item.group === "idle") return `Used ${ago(item.usedAt ?? 0, nowMs)} · ${item.note ?? "nothing left to save"}`;
  if (item.busy || item.note) return item.busy || item.note!;
  if (item.mergedIn) return `Merged in #${item.mergedIn}`;
  if (item.group === "caches") return "All projects";
  if (item.usedAt === null) return "";
  const used = ago(item.usedAt, nowMs);
  return item.group === "build" && !item.project && !item.folder ? `All projects, used ${used}` : `Used ${used}`;
}

export const KEPT: LeftAloneReason = { why: "You asked lpm never to clean this", inUse: false, kept: true };

const PROJECT = "project/";
const CACHE = "cache/";
const FOLDER = "folder/";
const isProjectPlace = (id: string) => id.startsWith(PROJECT);
/** One that someone added, and can take off the list again. */
export const isAddedFolder = (id: string) => id.startsWith(FOLDER);

/** The place to name when someone says never to clean `item`: all of a project,
 *  or a download cache. None for what can't be kept. */
export function keepPlace(item: DiskItem): string | null {
  if (item.project) return PROJECT + item.project;
  return item.id.startsWith(CACHE) ? item.id : null;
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

import { comesBack, keepsTick, type DiskGroupId } from "./diskGroups";
import type { DiskItem } from "./diskItems";

// What someone ticked and unticked on the Disk space page, on the computer it's
// about. Only what differs from lpm's own choice; src-tauri/src/disk/picks.rs
// keeps it and reads it the same way.
export interface DiskPicks {
  // A whole group, with whatever turns up in it later.
  groups: Readonly<Partial<Record<DiskGroupId, boolean>>>;
  // `at` is when, in Unix seconds.
  items: Readonly<Record<string, { group: DiskGroupId; on: boolean; at: number }>>;
  // How much of an item goes that says how old its parts are, by item: what nothing
  // used for so many days, or 0 for all of it. An older lpm there doesn't keep any.
  ages?: Readonly<Record<string, number>>;
}

export interface PickChange {
  group: DiskGroupId;
  // None is all of the group.
  items: string[] | null;
  // None leaves it to lpm again.
  on: boolean | null;
}

export const NO_PICKS: DiskPicks = { groups: {}, items: {} };

export const hasPicks = ({ groups, items }: DiskPicks) => Object.keys(groups).length + Object.keys(items).length > 0;

export function readPicks(raw: unknown): DiskPicks {
  const { groups, items, ages } = (raw ?? {}) as Partial<DiskPicks>;
  return { groups: groups ?? {}, items: items ?? {}, ...(ages && { ages }) };
}

/** lpm's own choice, where `picks` are kept. */
export const withoutPicks = ({ ages }: DiskPicks): DiskPicks => ({ ...NO_PICKS, ...(ages && { ages: {} }) });

const COPY_KEYS: Readonly<Partial<Record<DiskGroupId, string>>> = { copies: "copy", idle: "idle" };

/** A copy goes by its name on its own computer, whichever one asks. */
export function keyOf(item: DiskItem): string {
  const kind = COPY_KEYS[item.group];
  return kind ? `${kind}/${item.project}` : item.id;
}

/** The pick for `key`, or else for what it's part of: a tick for "build/web" from
 *  when that was all of a project's builds holds for each. */
function pickFor(picks: DiskPicks, key: string) {
  for (let id = key; ; id = id.slice(0, id.lastIndexOf("/"))) {
    const own = picks.items[id];
    if (own || !id.includes("/")) return own;
  }
}

// Using a simulator again takes back the tick to delete it.
const ownPick = (picks: DiskPicks, item: DiskItem) => {
  const own = pickFor(picks, keyOf(item));
  return own && (keepsTick(item.group) || (item.usedAt ?? 0) <= own.at) ? own.on : undefined;
};

export const isTicked = (item: DiskItem, picks: DiskPicks): boolean =>
  ownPick(picks, item) ?? picks.groups[item.group] ?? item.tick;

/** What to remember when `on` is chosen for `items` of one group, or for all of it. */
export function changeOf(
  group: DiskGroupId,
  items: readonly DiskItem[],
  on: boolean,
  picks: DiskPicks,
  whole: boolean,
): PickChange {
  if (whole && comesBack(group)) {
    return { group, items: null, on: items.every((i) => i.tick === on) ? null : on };
  }
  const keys = items.map(keyOf);
  const usual = applyPick(picks, { group, items: keys, on: null }, 0);
  return { group, items: keys, on: items.every((i) => isTicked(i, usual) === on) ? null : on };
}

const without = <T>(all: Readonly<Record<string, T>>, drop: (key: string, value: T) => boolean) =>
  Object.fromEntries(Object.entries(all).filter(([key, value]) => !drop(key, value)));

export function applyPick(picks: DiskPicks, { group, items, on }: PickChange, nowMs: number): DiskPicks {
  if (!items) {
    return {
      ...picks,
      groups: { ...without(picks.groups, (id) => id === group), ...(on !== null && { [group]: on }) },
      items: without(picks.items, (_, pick) => pick.group === group),
    };
  }
  const rest = without(picks.items, (id) => items.includes(id));
  const own = on === null ? [] : items.map((id) => [id, { group, on, at: Math.floor(nowMs / 1000) }]);
  return { ...picks, items: { ...rest, ...Object.fromEntries(own) } };
}

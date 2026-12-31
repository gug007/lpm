import { isSimulator, type DiskGroupId } from "./diskGroups";
import { cleaningPlan, itemTitle, type DiskGroupRow, type DiskItem } from "./diskItems";

// What a cleanup deletes for good, by name, to read before saying yes.

const MOST_NAMED = 5;

export interface GoneRow {
  id: string;
  name: string;
  // What goes with it, and what stays.
  about: string;
  bytes: number;
}

export interface GoneList {
  rows: GoneRow[];
  // The smaller ones, only counted.
  more: { count: number; bytes: number } | null;
}

const ABOUT: Readonly<Partial<Record<DiskGroupId, string>>> = {
  simulators: "With its apps and sign-ins",
  recent: "With its apps and sign-ins",
  emulators: "With its apps and sign-ins",
  copies: "With its .env files. Its work is already merged",
  folders: "Everything in it. The folder stays",
};

function aboutOf({ group, note }: DiskItem, isEmptied: boolean): string {
  if (isEmptied && isSimulator(group)) return "Only its apps and sign-ins go";
  if (group === "worktrees") return note ? `${note}. Its branch stays` : "Its branch and commits stay";
  if (group === "idle") return note ? `Only in it: ${note}` : "Nothing in it is left to save";
  return ABOUT[group] ?? "";
}

/** The ones of `groups` that can't be restored: first what holds work of its own, all
 *  of it named, and then the biggest. */
export function goneList(groups: readonly DiskGroupRow[], isEmptied: boolean): GoneList {
  const own = (item: DiskItem) => Number(!!item.onlyHere);
  const gone = cleaningPlan(groups.filter((g) => g.gone)).sort((a, b) => own(b) - own(a) || b.bytes - a.bytes);
  const named = Math.max(MOST_NAMED, gone.filter(own).length);
  const rest = gone.slice(named);
  return {
    rows: gone.slice(0, named).map((item) => ({
      id: item.id,
      name: itemTitle(item),
      about: aboutOf(item, isEmptied),
      bytes: item.bytes,
    })),
    more: rest.length > 0 ? { count: rest.length, bytes: rest.reduce((n, item) => n + item.bytes, 0) } : null,
  };
}

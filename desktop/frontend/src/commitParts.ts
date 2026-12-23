import { GitFileParts } from "../bridge/commands";
import { parseDiffRows, type DiffRow } from "./components/diffRows";
import { listPhrase } from "./cronDescribe";

/** A changed file as git_file_parts reads it (gitparts.rs). */
export interface FileParts {
  stamp: string;
  diff: string;
  parts: number;
  modeChanged: boolean;
}

/** The changes picked in one file, as a commit takes them. */
export interface PickedParts {
  path: string;
  stamp: string;
  parts: number[];
}

/** One change of a file: a run of added and removed lines. */
export interface FileChange {
  /** The line of the last commit's version it starts at. */
  oldStart: number;
  /** The line of the file it starts at. */
  newStart: number;
  removed: string[];
  added: string[];
}

/** A file's changes, and which of them each row of its diff is in. */
export interface FileChanges {
  stamp: string;
  rows: DiffRow[];
  changeOf: (number | null)[];
  changes: FileChange[];
  modeChanged: boolean;
}

/** The ticks of a file whose changes were picked one by one. */
export interface FilePick {
  path: string;
  stamp: string;
  ticked: ReadonlySet<number>;
  changes: FileChange[];
}

/** Null when the rows don't split the way lpm split the file: the ticks go by
 *  number, so both have to count the same changes. */
export function readFileChanges(file: FileParts): FileChanges | null {
  const rows = parseDiffRows(file.diff);
  const changes: FileChange[] = [];
  let open: FileChange | null = null;
  let oldNo = 0;
  let newNo = 0;
  const changeOf = rows.map((row) => {
    if (row.kind !== "code" || row.type === "ctx") {
      open = null;
      oldNo = row.kind === "code" ? (row.oldNo ?? 0) : 0;
      newNo = row.kind === "code" ? (row.newNo ?? 0) : 0;
      return null;
    }
    if (!open) {
      open = { oldStart: row.oldNo ?? oldNo + 1, newStart: row.newNo ?? newNo + 1, removed: [], added: [] };
      changes.push(open);
    }
    if (row.type === "add") open.added.push(row.text);
    else open.removed.push(row.text);
    return changes.length - 1;
  });
  if (changes.length !== file.parts) return null;
  return { stamp: file.stamp, rows, changeOf, changes, modeChanged: file.modeChanged };
}

/** The file's changes, or null when it only goes in whole. Throws where the lpm
 *  that has the project is too old to split a file. */
export async function loadFileChanges(cwd: string, path: string): Promise<FileChanges | null> {
  const file = await GitFileParts(cwd, path);
  return file ? readFileChanges(file) : null;
}

/** How a tick finds its change again once the file has changed: the same lines
 *  in the same place, or, after a hook reformatted them, the place alone. */
export type CarryBy = "text" | "place";

const place = (c: FileChange) => `${c.oldStart}:${c.removed.length}`;
const text = (c: FileChange) => JSON.stringify([c.oldStart, c.removed, c.added]);

/** `pick` on the file as it is now, and whether a tick has no change to go to. */
export function carryPick(pick: FilePick, next: FileChanges, by: CarryBy): { pick: FilePick; lost: boolean } {
  if (next.stamp === pick.stamp) return { pick, lost: false };
  const key = by === "place" ? place : text;
  const now = new Map(next.changes.map((c, i) => [key(c), i]));
  const ticked = new Set<number>();
  for (const i of pick.ticked) {
    const at = now.get(key(pick.changes[i]));
    if (at !== undefined) ticked.add(at);
  }
  return {
    pick: { path: pick.path, stamp: next.stamp, ticked, changes: next.changes },
    lost: ticked.size < pick.ticked.size,
  };
}

export interface RereadPicks {
  picks: FilePick[];
  /** The files that changed since they were picked. */
  moved: string[];
  /** Those with a tick that has no change to go to any more. */
  lost: string[];
}

/** Reads the picked files again and carries their ticks over. */
export async function rereadPicks(cwd: string, picks: FilePick[], by: CarryBy): Promise<RereadPicks> {
  const out: RereadPicks = { picks: [], moved: [], lost: [] };
  const read = await Promise.all(picks.map((pick) => loadFileChanges(cwd, pick.path).catch(() => undefined)));
  picks.forEach((pick, i) => {
    const next = read[i];
    // Out of reach for now: the commit itself checks the file again.
    if (next === undefined) {
      out.picks.push(pick);
      return;
    }
    const carried = next && carryPick(pick, next, by);
    if (!carried || carried.lost) out.lost.push(pick.path);
    if (carried?.pick !== pick) out.moved.push(pick.path);
    if (carried?.pick.ticked.size) out.picks.push(carried.pick);
  });
  return out;
}

export function toPickedParts(pick: FilePick): PickedParts {
  return { path: pick.path, stamp: pick.stamp, parts: [...pick.ticked].sort((a, b) => a - b) };
}

export const leavesSome = (pick: FilePick) => pick.ticked.size < pick.changes.length;

/** The lines the ticked changes add and remove. */
export function pickedLines(pick: FilePick): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const i of pick.ticked) {
    added += pick.changes[i].added.length;
    removed += pick.changes[i].removed.length;
  }
  return { added, removed };
}

export function lostTicksText(paths: string[]): string {
  const several = paths.length > 1;
  return `${listPhrase(paths)} changed. Check which of ${several ? "their" : "its"} changes are ticked.`;
}

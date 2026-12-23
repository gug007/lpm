import { useCallback, useMemo, useRef, useState } from "react";
import {
  carryPick,
  leavesSome,
  rereadPicks,
  toPickedParts,
  type CarryBy,
  type FileChanges,
  type FilePick,
  type PickedParts,
} from "../commitParts";

/** What a commit takes: files whole, and files with only some changes. */
export interface CommitContents {
  /** Every file in it. */
  paths: string[];
  /** The ones that go in whole. */
  files: string[];
  /** The ticked changes of the rest. */
  parts: PickedParts[];
  picks: FilePick[];
}

interface Selection {
  selected: ReadonlySet<string>;
  picks: ReadonlyMap<string, FilePick>;
}

const EMPTY: Selection = { selected: new Set(), picks: new Map() };

function withFiles({ selected, picks }: Selection, paths: string[], select: boolean): Selection {
  const nextSelected = new Set(selected);
  const nextPicks = new Map(picks);
  for (const path of paths) {
    if (select) nextSelected.add(path);
    else nextSelected.delete(path);
    nextPicks.delete(path);
  }
  return { selected: nextSelected, picks: nextPicks };
}

/** A pick with no tick left takes its file out of the commit. */
function withPick(selection: Selection, pick: FilePick): Selection {
  const next = withFiles(selection, [pick.path], pick.ticked.size > 0);
  return pick.ticked.size > 0 ? { ...next, picks: new Map(next.picks).set(pick.path, pick) } : next;
}

/** The commit window's ticks: a file goes in whole until one of its changes is
 *  ticked or unticked, and from then on just as it was read. */
export function useCommitSelection(projectPath: string) {
  const [selection, setSelection] = useState(EMPTY);
  // The commit and the reads it waits for want the ticks as they are by then.
  const latest = useRef(selection);
  const update = useCallback((change: (s: Selection) => Selection) => {
    latest.current = change(latest.current);
    setSelection(latest.current);
  }, []);

  const clear = useCallback(() => update(() => EMPTY), [update]);

  const selectFiles = useCallback(
    (paths: string[], select: boolean) => update((s) => withFiles(s, paths, select)),
    [update],
  );

  /** A file with some changes left out takes them all; else it is in or out. */
  const toggleFile = useCallback(
    (path: string) =>
      update((s) => {
        const pick = s.picks.get(path);
        return withFiles(s, [path], !s.selected.has(path) || (!!pick && leavesSome(pick)));
      }),
    [update],
  );

  const toggleChange = useCallback(
    (path: string, file: FileChanges, index: number) =>
      update((s) => {
        const { stamp, changes } = file;
        const own = s.picks.get(path);
        const pick = own && carryPick(own, file, "text").pick;
        const before = pick?.ticked ?? (s.selected.has(path) ? changes.map((_, i) => i) : []);
        const ticked = new Set(before);
        if (!ticked.delete(index)) ticked.add(index);
        return withPick(s, { path, stamp, ticked, changes });
      }),
    [update],
  );

  /** The file was read again: its ticks go to the same changes. True when one
   *  has none to go to. */
  const carry = useCallback(
    (path: string, next: FileChanges | null): boolean => {
      const pick = latest.current.picks.get(path);
      if (!pick || next?.stamp === pick.stamp) return false;
      const carried = next && carryPick(pick, next, "text");
      update((s) => (carried ? withPick(s, carried.pick) : withFiles(s, [path], false)));
      return !carried || carried.lost;
    },
    [update],
  );

  /** Drops files with nothing left to commit, and reads the picked ones again. */
  const refresh = useCallback(
    async (changed: string[], by: CarryBy) => {
      const still = new Set(changed);
      update((s) => withFiles(s, [...s.selected].filter((path) => !still.has(path)), false));
      const before = [...latest.current.picks.values()];
      if (before.length === 0) return { moved: [], lost: [] };
      const { picks, moved, lost } = await rereadPicks(projectPath, before, by);
      const read = new Map(picks.map((pick) => [pick.path, pick]));
      update((s) =>
        before.reduce((next, pick) => {
          // Ticked or unticked while it was being read.
          if (next.picks.get(pick.path) !== pick) return next;
          const now = read.get(pick.path);
          return now ? withPick(next, now) : withFiles(next, [pick.path], false);
        }, s),
      );
      return { moved, lost };
    },
    [projectPath, update],
  );

  const contents = useCallback((): CommitContents => {
    const { selected, picks } = latest.current;
    const picked = [...picks.values()];
    return {
      paths: [...selected],
      files: [...selected].filter((path) => !picks.has(path)),
      parts: picked.map(toPickedParts),
      picks: picked,
    };
  }, []);

  const partial = useMemo(
    () => new Set([...selection.picks.values()].filter(leavesSome).map((pick) => pick.path)),
    [selection.picks],
  );

  return {
    selected: selection.selected as Set<string>,
    picks: selection.picks,
    partial,
    clear,
    selectFiles,
    toggleFile,
    toggleChange,
    carry,
    refresh,
    contents,
  };
}

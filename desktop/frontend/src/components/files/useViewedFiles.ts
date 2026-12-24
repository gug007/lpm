import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GitFileMarks } from "../../../bridge/commands";
import { tickState, type FileMark } from "../../fileTicks";
import { useGitChanged } from "../../hooks/useGitChanged";
import { MACHINE } from "../../machineWords";
import { toast } from "../../notifications/toast";
import { peerLacks } from "../../peer/lacks";
import { isPeerRoot } from "../../peer/markers";
import { useFileReads, useFileTicksStore } from "../../store/fileTicks";
import type { ReviewMode } from "../review/reviewSource";
import type { ChangedFile } from "./useChangedFiles";

export interface ViewedFiles {
  viewed: ReadonlySet<string>;
  // Ticked, then changed.
  changed: ReadonlySet<string>;
  toggle: (path: string) => void;
}

interface Known {
  from: string;
  marks: Record<string, FileMark>;
}

const request = ({ path, status, oldPath }: ChangedFile) => ({ path, status, oldPath });

// The files ticked off in one review: the working copy, or the commits from
// `base` to `head`. Only ticked files are ever read, and only while the review
// is shown, so a review nobody ticks costs nothing.
export function useViewedFiles(
  root: string,
  files: readonly ChangedFile[],
  active: boolean,
  mode: ReviewMode = "working",
  base = "",
  head?: string,
): ViewedFiles {
  const reads = useFileReads(root);
  const from = [root, mode, base].join("\n");
  const review = [from, head ?? ""].join("\n");
  // A turn still going moves its head on at every edit: what is known stands
  // until the new head is read, so the ticks don't come and go.
  const [known, setKnown] = useState<Known>({ from, marks: {} });
  const marks = known.from === from ? known.marks : null;
  const ticked = useMemo(() => files.filter((f) => reads[f.path]), [files, reads]);
  const latest = useRef({ files, review, marks });
  latest.current = { files, review, marks };
  // The last ask about each file, by path: an earlier one's answer is dropped.
  const asked = useRef(new Map<string, number>());
  const asks = useRef(0);

  const note = useCallback(
    (next: Record<string, FileMark>) =>
      setKnown((prev) => ({ from, marks: prev.from === from ? { ...prev.marks, ...next } : next })),
    [from],
  );

  const read = useCallback(
    async (wanted: ChangedFile[]) => {
      if (wanted.length === 0) return;
      const ask = ++asks.current;
      for (const { path } of wanted) asked.current.set(path, ask);
      const next = await GitFileMarks(root, wanted.map(request), mode, base, head).catch(() => null);
      if (!next || latest.current.review !== review) return;
      note(Object.fromEntries(Object.entries(next).filter(([path]) => asked.current.get(path) === ask)));
    },
    [root, mode, base, head, review, note],
  );

  // All of them as the review comes on screen, then only the ones new to it: a
  // file that left the changes may come back as something else.
  const shown = useRef({ review: "", paths: new Set<string>() });
  useEffect(() => {
    if (!active) {
      shown.current.review = "";
      return;
    }
    const before = shown.current;
    shown.current = { review, paths: new Set(ticked.map((f) => f.path)) };
    const isRead = (path: string) => before.paths.has(path) && latest.current.marks?.[path];
    void read(before.review === review ? ticked.filter((f) => !isRead(f.path)) : ticked);
  }, [active, review, ticked, read]);

  const onChanged = useCallback(
    (changed: string[] | null) => void read(changed ? ticked.filter((f) => changed.includes(f.path)) : ticked),
    [ticked, read],
  );
  useGitChanged(root, onChanged, active);

  const toggle = useCallback(
    async (path: string) => {
      const file = latest.current.files.find((f) => f.path === path);
      if (!file) return;
      try {
        const mark = (await GitFileMarks(root, [request(file)], mode, base, head))[path];
        if (!mark || latest.current.review !== review) return;
        asked.current.set(path, ++asks.current);
        note({ [path]: mark });
        useFileTicksStore.getState().toggle(root, path, mark);
      } catch (err) {
        const tooOld = isPeerRoot(root) && peerLacks("git_file_marks", err);
        toast.error(tooOld ? `Update lpm on ${MACHINE.otherMachine} to tick its files off here` : "Couldn't tick the file off", {
          description: tooOld ? undefined : String(err),
        });
      }
    },
    [root, mode, base, head, review, note],
  );

  return useMemo(() => {
    const viewed = new Set<string>();
    const changed = new Set<string>();
    for (const { path } of ticked) {
      const mark = marks?.[path];
      const state = mark ? tickState(reads[path], mark) : null;
      if (state) (state === "viewed" ? viewed : changed).add(path);
    }
    return { viewed, changed, toggle: (path: string) => void toggle(path) };
  }, [ticked, marks, reads, toggle]);
}

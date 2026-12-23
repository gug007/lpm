import { useEffect, useMemo, useState } from "react";
import { GitFileLineCounts } from "../../bridge/commands";
import { pickedLines, type FilePick } from "../commitParts";

interface FileLines {
  path: string;
  added: number;
  removed: number;
}

const NO_PICKS: ReadonlyMap<string, FilePick> = new Map();

// The lines each changed file adds and removes, and the total over the selected
// ones, of which a file picked change by change counts those ticked, recounted whenever the file list reloads. Null until counted, and on a
// paired Mac whose older lpm can't count.
export function useSelectedLineCounts(
  projectPath: string,
  files: readonly unknown[],
  selected: ReadonlySet<string>,
  picks: ReadonlyMap<string, FilePick> = NO_PICKS,
) {
  const [counts, setCounts] = useState<Map<string, FileLines> | null>(null);

  useEffect(() => {
    if (!projectPath || files.length === 0) {
      setCounts(null);
      return;
    }
    let cancelled = false;
    (GitFileLineCounts(projectPath) as Promise<FileLines[]>)
      .then((list) => {
        if (!cancelled) setCounts(new Map(list.map((f) => [f.path, f])));
      })
      .catch(() => {
        if (!cancelled) setCounts(null);
      });
    return () => {
      cancelled = true;
    };
  }, [projectPath, files]);

  const selectedTotal = useMemo(() => {
    if (!counts) return null;
    let added = 0;
    let removed = 0;
    for (const path of selected) {
      const pick = picks.get(path);
      const c = pick ? pickedLines(pick) : counts.get(path);
      if (!c) continue;
      added += c.added;
      removed += c.removed;
    }
    return { added, removed };
  }, [counts, selected, picks]);

  return { selected: selectedTotal, byPath: counts };
}
